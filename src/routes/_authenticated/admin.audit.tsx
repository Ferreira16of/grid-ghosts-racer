import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { sb } from "@/lib/sb";
import { toast } from "sonner";
import { fmtDateTime } from "@/lib/format";
import { openf1, fastestLapDriver } from "@/lib/openf1";
import { computeDriverPoints, DEFAULT_RULES } from "@/lib/scoring";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/admin/audit")({ component: AdminAudit });

// Map OpenF1 session_name to our session_kind enum
function mapSessionKind(name: string, type: string): string | null {
  const n = name.toLowerCase();
  if (n.includes("practice 1")) return "fp1";
  if (n.includes("practice 2")) return "fp2";
  if (n.includes("practice 3")) return "fp3";
  if (n.includes("sprint qualifying") || n.includes("sprint shootout")) return "sprint_quali";
  if (n === "sprint" || (type?.toLowerCase() === "race" && n.includes("sprint"))) return "sprint";
  if (n === "qualifying" || n.includes("qualifying")) return "quali";
  if (n === "race") return "race";
  return null;
}

function AdminAudit() {
  const qc = useQueryClient();
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const push = (m: string) => setLog(l => [`${new Date().toLocaleTimeString()} — ${m}`, ...l].slice(0, 300));

  const { data: jobs } = useQuery({ queryKey: ["sync-jobs"], queryFn: async () => (await sb.from("sync_jobs").select("*").order("started_at", { ascending: false }).limit(50)).data ?? [] });
  const { data: gps } = useQuery({ queryKey: ["gps-sync"], queryFn: async () => (await sb.from("gps").select("id, round, name, openf1_meeting_key, race_at, picks_lock_at").eq("season_id", 2026).order("round")).data ?? [] });

  async function logJob(kind: string, status: "success" | "error", result: any = {}) {
    try {
      const { error } = await sb.from("sync_jobs").insert({ kind, status, result, finished_at: new Date().toISOString() });
      if (error) {
        // Não deixa a auditoria derrubar um sync que já deu certo.
        // Falta rodar MIGRATION_V3.sql (grants + policies de admin em sync_jobs)?
        push(`(audit) ${error.message}`);
      }
      qc.invalidateQueries({ queryKey: ["sync-jobs"] });
    } catch (e: any) {
      push(`(audit) ${e?.message ?? String(e)}`);
    }
  }

  async function syncCalendar() {
    setBusy(true);
    try {
      push("Buscando calendário OpenF1 2026…");
      const meetings = await openf1.meetings(2026);
      push(`${meetings.length} meetings encontrados.`);
      // Sort by date to compute round numbers
      const sorted = [...meetings].sort((a, b) => new Date(a.date_start).getTime() - new Date(b.date_start).getTime());
      for (let i = 0; i < sorted.length; i++) {
        const m = sorted[i];
        const round = i + 1;
        // Fetch sessions to determine race_at + picks_lock_at (quali start)
        push(`R${round} ${m.meeting_name} — buscando sessions…`);
        let raceAt: string | null = null;
        let qualiAt: string | null = null;
        try {
          const sessions = await openf1.sessions(m.meeting_key);
          const race = sessions.find(s => mapSessionKind(s.session_name, s.session_type) === "race");
          const quali = sessions.find(s => mapSessionKind(s.session_name, s.session_type) === "quali");
          const sprintQuali = sessions.find(s => mapSessionKind(s.session_name, s.session_type) === "sprint_quali");
          raceAt = race?.date_start ?? null;
          // picks_lock_at prefers sprint_quali if present (weekend starts earlier), else quali
          qualiAt = (sprintQuali ?? quali)?.date_start ?? null;

          const { data: gpRow, error: upErr } = await sb.from("gps").upsert({
            season_id: 2026, round,
            name: m.meeting_name, short_name: m.circuit_short_name,
            circuit_name: m.circuit_short_name, country: m.country_name,
            race_at: raceAt ?? m.date_start,
            picks_lock_at: qualiAt ?? raceAt ?? m.date_start,
            openf1_meeting_key: m.meeting_key,
          }, { onConflict: "season_id,round" }).select("id").maybeSingle();
          if (upErr) throw upErr;

          if (gpRow?.id) {
            // Upsert sessions
            for (const s of sessions) {
              const kind = mapSessionKind(s.session_name, s.session_type);
              if (!kind) continue;
              await sb.from("sessions").upsert({
                gp_id: gpRow.id, kind,
                starts_at: s.date_start, ends_at: s.date_end,
                openf1_session_key: s.session_key,
              }, { onConflict: "gp_id,kind" });
            }
          }
        } catch (e: any) {
          push(`  ! ${m.meeting_name}: ${e.message}`);
        }
      }
      push("Calendário + sessions sincronizados.");
      await logJob("sync_calendar", "success", { count: sorted.length });
      qc.invalidateQueries();
      toast.success("Calendário sincronizado!");
    } catch (e: any) {
      push(`ERRO: ${e.message}`);
      await logJob("sync_calendar", "error", { error: e.message });
      toast.error(e.message);
    } finally { setBusy(false); }
  }

  async function syncDrivers() {
    setBusy(true);
    try {
      push("Buscando roster OpenF1…");
      const meetings = await openf1.meetings(2026);
      if (!meetings.length) throw new Error("Sem meetings 2026");
      const last = meetings[meetings.length - 1];
      const sessions = await openf1.sessions(last.meeting_key);
      const target = sessions[sessions.length - 1];
      const drivers = await openf1.drivers(target.session_key);
      push(`${drivers.length} pilotos no session_key ${target.session_key}`);
      let updated = 0;
      for (const d of drivers) {
        const { data: existing } = await sb.from("drivers")
          .select("id").eq("season_id", 2026).eq("openf1_driver_number", d.driver_number).maybeSingle();
        if (existing) {
          await sb.from("drivers").update({
            headshot_url: d.headshot_url, first_name: d.first_name, last_name: d.last_name,
            short_code: d.name_acronym, country: d.country_code,
          }).eq("id", existing.id);
          updated++;
        }
      }
      push(`${updated} pilotos atualizados.`);
      await logJob("sync_drivers", "success", { updated });
      toast.success(`${updated} pilotos sincronizados`);
      qc.invalidateQueries();
    } catch (e: any) {
      push(`ERRO: ${e.message}`);
      await logJob("sync_drivers", "error", { error: e.message });
      toast.error(e.message);
    } finally { setBusy(false); }
  }

  async function syncGpResults(gp: any) {
    setBusy(true);
    try {
      if (!gp.openf1_meeting_key) throw new Error("GP sem openf1_meeting_key. Rode 'Sync calendário' primeiro.");
      push(`Buscando sessions do ${gp.name}…`);
      const sessions = await openf1.sessions(gp.openf1_meeting_key);
      const race = sessions.find(s => mapSessionKind(s.session_name, s.session_type) === "race");
      if (!race) throw new Error("Sem sessão Race");

      push(`Race session ${race.session_key}. Puxando resultados/laps/grid…`);
      const safe = async <T,>(p: Promise<T[]>, label: string): Promise<T[]> => {
        try { return await p; } catch (e: any) { push(`  ${label} indisponível (${e.message}) — seguindo sem.`); return []; }
      };
      const [results, laps, grid] = await Promise.all([
        safe(openf1.results(race.session_key), "results"),
        safe(openf1.laps(race.session_key), "laps"),
        safe(openf1.grid(race.session_key), "starting_grid"),
      ]);
      if (results.length === 0) throw new Error("Sem resultados da OpenF1 para essa corrida ainda.");
      const flDriver = fastestLapDriver(laps);
      let poleDriver: number | undefined = grid.find(g => g.position === 1)?.driver_number;
      if (poleDriver == null) {
        const quali = sessions.find(s => mapSessionKind(s.session_name, s.session_type) === "quali");
        if (quali) {
          const qres = await safe(openf1.results(quali.session_key), "quali results");
          poleDriver = (qres as any[]).find(r => r.position === 1)?.driver_number;
        }
      }
      push(`FL: #${flDriver ?? "?"}, Pole: #${poleDriver ?? "?"}.`);

      const { data: rulesRow } = await sb.from("scoring_config").select("config").eq("id", 1).maybeSingle();
      const rules = (rulesRow?.config as any) ?? DEFAULT_RULES;

      const { data: allDrivers } = await sb.from("drivers").select("id, openf1_driver_number").eq("season_id", 2026);
      const byNum = new Map((allDrivers ?? []).map(d => [d.openf1_driver_number, d.id]));

      const { data: raceSessionRow } = await sb.from("sessions")
        .select("id").eq("gp_id", gp.id).eq("kind", "race").maybeSingle();

      const driverPointsMap = new Map<string, number>();
      for (const r of results) {
        const drvId = byNum.get(r.driver_number);
        if (!drvId) continue;
        const pts = computeDriverPoints({
          position: r.position,
          isDnf: !!r.dnf,
          isPole: r.driver_number === poleDriver,
          isFastestLap: r.driver_number === flDriver,
          rules,
        });
        driverPointsMap.set(drvId, pts);
        if (raceSessionRow?.id) {
          await sb.from("race_results").upsert({
            session_id: raceSessionRow.id, driver_id: drvId,
            position: r.position, grid_position: grid.find(g => g.driver_number === r.driver_number)?.position ?? null,
            laps_completed: r.number_of_laps ?? 0,
            status: r.dnf ? "DNF" : r.dsq ? "DSQ" : r.dns ? "DNS" : "Finished",
            is_dnf: !!r.dnf, is_fastest_lap: r.driver_number === flDriver, is_pole: r.driver_number === poleDriver,
            points_awarded: pts,
          }, { onConflict: "session_id,driver_id" });
        }
      }

      // Increment driver totals
      for (const [drvId, pts] of driverPointsMap) {
        const { data: cur } = await sb.from("drivers").select("total_points").eq("id", drvId).maybeSingle();
        await sb.from("drivers").update({ total_points: (cur?.total_points ?? 0) + pts }).eq("id", drvId);
      }

      // Update picks
      const { data: picks } = await sb.from("gp_picks").select("*").eq("gp_id", gp.id);
      for (const p of picks ?? []) {
        const total = (driverPointsMap.get(p.driver1_id) ?? 0)
                    + (driverPointsMap.get(p.driver2_id) ?? 0)
                    + (driverPointsMap.get(p.driver3_id) ?? 0)
                    + (driverPointsMap.get(p.reserve_driver_id) ?? 0) * 0.5;
        await sb.from("gp_picks").update({ total_points: Math.round(total), locked: true }).eq("id", p.id);
      }

      // Auto-recompute driver prices via RPC (usa média deste GP)
      push("Recalculando preços dinâmicos automáticos…");
      const { error: priceErr } = await sb.rpc("recompute_driver_prices", { _gp_id: gp.id });
      if (priceErr) push(`  ! preço: ${priceErr.message}`);
      else push("  ✓ preços atualizados.");

      push(`Pontos aplicados. ${picks?.length ?? 0} escalações atualizadas.`);
      await logJob("sync_results", "success", { gp: gp.name, drivers: driverPointsMap.size, picks: picks?.length ?? 0 });
      toast.success(`${gp.name}: pontos + preços aplicados`);
      qc.invalidateQueries();
    } catch (e: any) {
      push(`ERRO: ${e.message}`);
      await logJob("sync_results", "error", { gp: gp.name, error: e.message });
      toast.error(e.message);
    } finally { setBusy(false); }
  }

  async function closeMarketNow() {
    setBusy(true);
    try {
      const { error } = await sb.rpc("auto_close_market");
      if (error) throw error;
      push("Mercado fechado (picks expirados travados).");
      toast.success("Mercado fechado");
      await logJob("close_market", "success");
      qc.invalidateQueries();
    } catch (e: any) {
      toast.error(e.message);
      await logJob("close_market", "error", { error: e.message });
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-5">
      <h1 className="font-display text-2xl font-bold">Sync OpenF1 & Automação</h1>

      <section className="rounded-xl border border-border bg-card p-4 space-y-3">
        <h2 className="font-bold">Ações rápidas</h2>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy} onClick={syncCalendar}>Sync calendário + sessions</Button>
          <Button size="sm" disabled={busy} onClick={syncDrivers}>Sync pilotos (fotos+nomes)</Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={closeMarketNow}>Fechar mercado agora</Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Fonte: OpenF1. Preços recalculam automaticamente ao sincronizar resultado de um GP.
          Em produção, o endpoint <code className="text-primary">/api/public/cron/sync</code> roda a cada 10 min pelo Vercel Cron
          (configurado em <code>vercel.json</code>). Se preferir pg_cron no Supabase, primeiro habilite as extensões
          <code> pg_cron</code> e <code>pg_net</code> em Database → Extensions e então rode o SQL de agendamento
          usando o schema <code>cron</code>.
        </p>
      </section>

      <section>
        <h2 className="font-bold mb-2">GPs — sincronizar resultado</h2>
        <div className="rounded-xl border border-border bg-card divide-y divide-border">
          {gps?.map(g => (
            <div key={g.id} className="p-3 flex items-center justify-between gap-3 flex-wrap">
              <div>
                <div className="font-semibold text-sm">R{g.round} — {g.name}</div>
                <div className="text-xs text-muted-foreground">Race: {fmtDateTime(g.race_at)} • meeting: {g.openf1_meeting_key ?? "—"}</div>
              </div>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => syncGpResults(g)}>
                Sync resultado + pontos + preços
              </Button>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="font-bold mb-2">Log ao vivo</h2>
        <div className="rounded-xl border border-border bg-card p-3 h-56 overflow-auto text-xs font-mono space-y-0.5">
          {log.length ? log.map((l, i) => <div key={i}>{l}</div>) : <div className="text-muted-foreground">Nenhuma ação ainda.</div>}
        </div>
      </section>

      <section>
        <h2 className="font-bold mb-2">Histórico de jobs</h2>
        <div className="rounded-xl border border-border bg-card divide-y divide-border">
          {jobs?.length ? jobs.map(j => (
            <div key={j.id} className="p-3 flex justify-between text-sm">
              <span>{j.kind} — <span className={j.status === "error" ? "text-destructive" : j.status === "success" ? "text-primary" : ""}>{j.status}</span></span>
              <span className="text-xs text-muted-foreground">{fmtDateTime(j.started_at)}</span>
            </div>
          )) : <div className="p-3 text-sm text-muted-foreground">Nenhum job ainda.</div>}
        </div>
      </section>
    </div>
  );
}
