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

function AdminAudit() {
  const qc = useQueryClient();
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const push = (m: string) => setLog(l => [`${new Date().toLocaleTimeString()} — ${m}`, ...l].slice(0, 200));

  const { data: jobs } = useQuery({ queryKey: ["sync-jobs"], queryFn: async () => (await sb.from("sync_jobs").select("*").order("started_at", { ascending: false }).limit(50)).data ?? [] });
  const { data: gps } = useQuery({ queryKey: ["gps-sync"], queryFn: async () => (await sb.from("gps").select("id, round, name, openf1_meeting_key, race_at").eq("season_id", 2026).order("round")).data ?? [] });

  async function logJob(kind: string, status: "success" | "error", result: any = {}) {
    await sb.from("sync_jobs").insert({ kind, status, result, finished_at: new Date().toISOString() });
    qc.invalidateQueries({ queryKey: ["sync-jobs"] });
  }

  async function syncCalendar() {
    setBusy(true);
    try {
      push("Buscando calendário OpenF1 2026…");
      const meetings = await openf1.meetings(2026);
      push(`${meetings.length} eventos encontrados.`);
      for (const m of meetings) {
        // Round derived from date order — assign sequentially
        const round = meetings.indexOf(m) + 1;
        await sb.from("gps").upsert({
          season_id: 2026, round,
          name: m.meeting_name, short_name: m.circuit_short_name,
          circuit_name: m.circuit_short_name, country: m.country_name,
          race_at: m.date_start, openf1_meeting_key: m.meeting_key,
        }, { onConflict: "season_id,round" });
      }
      push("Calendário sincronizado.");
      await logJob("sync_calendar", "success", { count: meetings.length });
      qc.invalidateQueries({ queryKey: ["gps-sync"] });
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
      // Latest session with roster
      push("Buscando roster OpenF1…");
      const meetings = await openf1.meetings(2026);
      if (!meetings.length) throw new Error("Sem meetings 2026");
      const sessions = await openf1.sessions(meetings[meetings.length - 1].meeting_key);
      const target = sessions[sessions.length - 1];
      const drivers = await openf1.drivers(target.session_key);
      push(`${drivers.length} pilotos no session_key ${target.session_key}`);
      let updated = 0;
      for (const d of drivers) {
        // Match by openf1_driver_number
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
      push(`${updated} pilotos atualizados (foto/nome/país).`);
      await logJob("sync_drivers", "success", { updated });
      toast.success(`${updated} pilotos sincronizados`);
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
      push(`Buscando sessões do ${gp.name}…`);
      const sessions = await openf1.sessions(gp.openf1_meeting_key);
      const race = sessions.find(s => s.session_type === "Race" && s.session_name === "Race");
      const quali = sessions.find(s => s.session_name === "Qualifying");
      if (!race) throw new Error("Sem sessão Race");
      push(`Race session ${race.session_key}. Puxando resultados/laps/grid…`);
      const [results, laps, grid] = await Promise.all([openf1.results(race.session_key), openf1.laps(race.session_key), openf1.grid(race.session_key)]);
      const flDriver = fastestLapDriver(laps);
      const poleDriver = grid.find(g => g.position === 1)?.driver_number;
      push(`FL: #${flDriver ?? "?"}, Pole: #${poleDriver ?? "?"}. Aplicando pontos…`);

      // Get scoring rules
      const { data: rulesRow } = await sb.from("scoring_rules").select("rules").eq("season_id", 2026).maybeSingle();
      const rules = (rulesRow?.rules as any) ?? DEFAULT_RULES;

      // Load season drivers to map openf1_driver_number → id
      const { data: allDrivers } = await sb.from("drivers").select("id, openf1_driver_number").eq("season_id", 2026);
      const byNum = new Map((allDrivers ?? []).map(d => [d.openf1_driver_number, d.id]));

      // Compute driver points and save to a helper table via updating drivers.total_points delta.
      // For simplicity, also aggregate into gp_picks.total_points afterwards.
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
      }

      // Persist per-driver GP points into a lightweight table (create if needed)
      // We'll write into `race_results` for each session_id if it exists; skip if session not seeded.
      // Store aggregated into `drivers.total_points` (increment) + gp_picks.total_points
      for (const [drvId, pts] of driverPointsMap) {
        // Increment driver total
        const { data: cur } = await sb.from("drivers").select("total_points").eq("id", drvId).maybeSingle();
        await sb.from("drivers").update({ total_points: (cur?.total_points ?? 0) + pts }).eq("id", drvId);
      }

      // Recalculate gp_picks.total_points for this GP
      const { data: picks } = await sb.from("gp_picks").select("*").eq("gp_id", gp.id);
      for (const p of picks ?? []) {
        const total = (driverPointsMap.get(p.driver1_id) ?? 0)
                    + (driverPointsMap.get(p.driver2_id) ?? 0)
                    + (driverPointsMap.get(p.driver3_id) ?? 0)
                    + (driverPointsMap.get(p.reserve_driver_id) ?? 0) * 0.5; // reserva vale metade
        await sb.from("gp_picks").update({ total_points: Math.round(total), locked: true }).eq("id", p.id);
      }

      push(`Pontos aplicados. ${picks?.length ?? 0} escalações atualizadas.`);
      await logJob("sync_results", "success", { gp: gp.name, drivers: driverPointsMap.size, picks: picks?.length ?? 0 });
      toast.success(`${gp.name}: pontos aplicados`);
      qc.invalidateQueries();
    } catch (e: any) {
      push(`ERRO: ${e.message}`);
      await logJob("sync_results", "error", { gp: gp.name, error: e.message });
      toast.error(e.message);
    } finally { setBusy(false); }
  }

  async function recomputePrices() {
    setBusy(true);
    try {
      push("Recalculando preços dinâmicos…");
      const { data: drivers } = await sb.from("drivers").select("id, price, total_points").eq("season_id", 2026);
      for (const d of drivers ?? []) {
        // Simple model: new_price = base(10M) + 0.5M per point, clamped
        const target = Math.max(4000000, Math.min(35000000, 10000000 + (d.total_points || 0) * 500000));
        await sb.from("drivers").update({ price: target }).eq("id", d.id);
      }
      push(`${drivers?.length ?? 0} preços atualizados.`);
      await logJob("recompute_prices", "success", { count: drivers?.length });
      toast.success("Preços recalculados");
      qc.invalidateQueries();
    } catch (e: any) {
      push(`ERRO: ${e.message}`);
      await logJob("recompute_prices", "error", { error: e.message });
      toast.error(e.message);
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Sync OpenF1 & Automação</h1>

      <section className="rounded-xl border border-border bg-card p-4 space-y-3">
        <h2 className="font-bold">Ações rápidas</h2>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy} onClick={syncCalendar}>Sync calendário 2026</Button>
          <Button size="sm" disabled={busy} onClick={syncDrivers}>Sync pilotos (fotos + nomes)</Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={recomputePrices}>Recalcular preços</Button>
        </div>
        <p className="text-xs text-muted-foreground">Fonte: api.openf1.org. Dados públicos, sem key.</p>
      </section>

      <section>
        <h2 className="font-bold mb-2">GPs — sincronizar resultado individual</h2>
        <div className="rounded-xl border border-border bg-card divide-y divide-border">
          {gps?.map(g => (
            <div key={g.id} className="p-3 flex items-center justify-between gap-3 flex-wrap">
              <div>
                <div className="font-semibold text-sm">R{g.round} — {g.name}</div>
                <div className="text-xs text-muted-foreground">{fmtDateTime(g.race_at)} • meeting_key: {g.openf1_meeting_key ?? "—"}</div>
              </div>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => syncGpResults(g)}>
                Sync resultado + pontos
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
