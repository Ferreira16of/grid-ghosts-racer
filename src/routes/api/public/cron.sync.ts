// Public cron endpoint — called by Vercel Cron / pg_cron / external scheduler.
// Auth: pass `?token=<CRON_SECRET>` or `Authorization: Bearer <CRON_SECRET>`.
// Actions per call:
//   1) auto_close_market()  — lock picks whose GP window has ended
//   2) For each 2026 GP whose race_at < now AND has no race_results yet:
//        - fetch OpenF1 results/laps/grid
//        - compute per-driver points
//        - upsert race_results
//        - increment driver total_points
//        - update gp_picks.total_points (reserve = 50%)
//        - call rpc recompute_driver_prices (dynamic prices)
import { createFileRoute } from "@tanstack/react-router";

const OPENF1 = "https://api.openf1.org/v1";

async function openf1<T>(path: string, params: Record<string, string | number>): Promise<T[]> {
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
  const res = await fetch(`${OPENF1}/${path}?${qs}`);
  if (!res.ok) throw new Error(`openf1 ${path}: ${res.status}`);
  return res.json();
}

function mapSessionKind(name: string, type: string): string | null {
  const n = name.toLowerCase();
  if (n.includes("practice 1")) return "fp1";
  if (n.includes("practice 2")) return "fp2";
  if (n.includes("practice 3")) return "fp3";
  if (n.includes("sprint qualifying") || n.includes("sprint shootout")) return "sprint_quali";
  if (n === "sprint" || (type?.toLowerCase() === "race" && n.includes("sprint"))) return "sprint";
  if (n.includes("qualifying")) return "quali";
  if (n === "race") return "race";
  return null;
}

const DEFAULT_POINTS: Record<number, number> = { 1: 25, 2: 18, 3: 15, 4: 12, 5: 10, 6: 8, 7: 6, 8: 4, 9: 2, 10: 1 };

function pointsFor(pos: number | null, isPole: boolean, isFl: boolean, isDnf: boolean): number {
  let p = 0;
  if (pos && DEFAULT_POINTS[pos]) p += DEFAULT_POINTS[pos];
  if (isPole) p += 3;
  if (isFl) p += 5;
  if (isDnf) p += -5;
  return p;
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export const Route = createFileRoute("/api/public/cron/sync")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      GET: async ({ request }) => handle(request),
      POST: async ({ request }) => handle(request),
    },
  },
});

async function handle(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const token = url.searchParams.get("token") ?? request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    const secret = process.env.CRON_SECRET ?? "";
    if (!secret || token !== secret) {
      return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { "Content-Type": "application/json", ...CORS } });
    }

    const { sbAdmin } = await import("@/lib/sb.server");
    const sb = sbAdmin();

    const log: string[] = [];
    const jobStart = new Date().toISOString();

    // 1) fecha mercado
    try {
      const { error } = await sb.rpc("auto_close_market");
      if (error) log.push(`close_market error: ${error.message}`);
      else log.push("market closed for expired GPs");
    } catch (e: any) { log.push(`close_market throw: ${e.message}`); }

    // 2) sincroniza resultados dos GPs cuja corrida já passou e ainda não tem race_results
    const nowIso = new Date().toISOString();
    const { data: pending } = await sb
      .from("gps")
      .select("id, round, name, openf1_meeting_key, race_at")
      .eq("season_id", 2026)
      .lt("race_at", nowIso)
      .not("openf1_meeting_key", "is", null);

    const syncedGps: string[] = [];
    for (const gp of pending ?? []) {
      // já sincronizado?
      const { data: raceSession } = await sb.from("sessions").select("id").eq("gp_id", gp.id).eq("kind", "race").maybeSingle();
      if (raceSession?.id) {
        const { count } = await sb.from("race_results").select("id", { count: "exact", head: true }).eq("session_id", raceSession.id);
        if ((count ?? 0) > 0) continue; // já tem resultados
      }

      try {
        log.push(`syncing R${gp.round} ${gp.name}…`);
        const sessions = await openf1<any>("sessions", { meeting_key: gp.openf1_meeting_key! });
        const race = sessions.find(s => mapSessionKind(s.session_name, s.session_type) === "race");
        if (!race) { log.push(`  no race session`); continue; }

        // Upsert sessions
        for (const s of sessions) {
          const kind = mapSessionKind(s.session_name, s.session_type);
          if (!kind) continue;
          await sb.from("sessions").upsert({
            gp_id: gp.id, kind, starts_at: s.date_start, ends_at: s.date_end, openf1_session_key: s.session_key,
          }, { onConflict: "gp_id,kind" });
        }

        const safe = async <T,>(p: Promise<T[]>, label: string): Promise<T[]> => {
          try { return await p; } catch (e: any) { log.push(`  ${label} unavailable (${e.message})`); return []; }
        };
        const [results, laps, grid] = await Promise.all([
          safe(openf1<any>("session_result", { session_key: race.session_key }), "results"),
          safe(openf1<any>("laps", { session_key: race.session_key }), "laps"),
          safe(openf1<any>("starting_grid", { session_key: race.session_key }), "starting_grid"),
        ]);
        if (results.length === 0) { log.push(`  R${gp.round} sem resultados ainda, pulando`); continue; }

        // Fastest lap
        const best: Record<number, number> = {};
        for (const l of laps) if (l.lap_duration != null) {
          if (!(l.driver_number in best) || l.lap_duration < best[l.driver_number]) best[l.driver_number] = l.lap_duration;
        }
        let flDriver: number | null = null; let flTime = Infinity;
        for (const [num, t] of Object.entries(best)) if (t < flTime) { flTime = t; flDriver = Number(num); }
        const poleDriver = grid.find(g => g.position === 1)?.driver_number ?? null;

        const { data: raceRow } = await sb.from("sessions").select("id").eq("gp_id", gp.id).eq("kind", "race").maybeSingle();
        if (!raceRow?.id) { log.push(`  no race row after upsert`); continue; }

        const { data: allDrivers } = await sb.from("drivers").select("id, openf1_driver_number, total_points").eq("season_id", 2026);
        const byNum = new Map((allDrivers ?? []).map(d => [d.openf1_driver_number, d]));

        const gainByDriver = new Map<string, number>();
        for (const r of results) {
          const drv = byNum.get(r.driver_number); if (!drv) continue;
          const pts = pointsFor(r.position, r.driver_number === poleDriver, r.driver_number === flDriver, !!r.dnf);
          gainByDriver.set(drv.id, pts);
          await sb.from("race_results").upsert({
            session_id: raceRow.id, driver_id: drv.id,
            position: r.position, grid_position: grid.find(g => g.driver_number === r.driver_number)?.position ?? null,
            laps_completed: r.number_of_laps ?? 0,
            status: r.dnf ? "DNF" : r.dsq ? "DSQ" : r.dns ? "DNS" : "Finished",
            is_dnf: !!r.dnf, is_fastest_lap: r.driver_number === flDriver, is_pole: r.driver_number === poleDriver,
            points_awarded: pts,
          }, { onConflict: "session_id,driver_id" });
        }

        // Incrementa driver totals
        for (const [drvId, gain] of gainByDriver) {
          const cur = (allDrivers ?? []).find(d => d.id === drvId);
          await sb.from("drivers").update({ total_points: (cur?.total_points ?? 0) + gain }).eq("id", drvId);
        }

        // Picks
        const { data: picks } = await sb.from("gp_picks").select("id, driver1_id, driver2_id, driver3_id, reserve_driver_id").eq("gp_id", gp.id);
        for (const p of picks ?? []) {
          const total = (gainByDriver.get(p.driver1_id) ?? 0)
                      + (gainByDriver.get(p.driver2_id) ?? 0)
                      + (gainByDriver.get(p.driver3_id) ?? 0)
                      + (gainByDriver.get(p.reserve_driver_id) ?? 0) * 0.5;
          await sb.from("gp_picks").update({ total_points: Math.round(total), locked: true }).eq("id", p.id);
        }

        // Preços dinâmicos
        await sb.rpc("recompute_driver_prices", { _gp_id: gp.id });

        log.push(`  R${gp.round} done: ${gainByDriver.size} drivers, ${picks?.length ?? 0} picks`);
        syncedGps.push(gp.name);
      } catch (e: any) {
        log.push(`  R${gp.round} error: ${e.message}`);
      }
    }

    await sb.from("sync_jobs").insert({
      kind: "cron_sync",
      status: log.some(l => l.includes("error")) ? "error" : "success",
      result: { log, synced: syncedGps },
      started_at: jobStart,
      finished_at: new Date().toISOString(),
    });

    return new Response(JSON.stringify({ ok: true, synced: syncedGps, log }, null, 2), {
      status: 200, headers: { "Content-Type": "application/json", ...CORS },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message ?? String(e) }), {
      status: 500, headers: { "Content-Type": "application/json", ...CORS },
    });
  }
}
