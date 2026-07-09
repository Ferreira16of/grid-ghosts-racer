import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { sb } from "@/lib/sb";
import { toast } from "sonner";
import { fmtDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/admin/audit")({ component: AdminAudit });

function AdminAudit() {
  const qc = useQueryClient();
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const push = (m: string) => setLog(l => [`${new Date().toLocaleTimeString()} — ${m}`, ...l].slice(0, 300));

  const { data: jobs } = useQuery({ queryKey: ["sync-jobs"], queryFn: async () => (await sb.from("sync_jobs").select("*").order("started_at", { ascending: false }).limit(50)).data ?? [] });
  const { data: gps } = useQuery({ queryKey: ["gps-sync"], queryFn: async () => (await sb.from("gps").select("id, round, name, openf1_meeting_key, race_at, picks_lock_at").eq("season_id", 2026).order("round")).data ?? [] });

  async function callSync(action: "calendar" | "drivers" | "results" | "close_market", gp?: any) {
    setBusy(true);
    try {
      push(action === "results" && gp ? `Iniciando sync server-side de ${gp.name}…` : `Iniciando ${action} server-side…`);
      const { data } = await sb.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Sessão expirada. Faça login novamente.");
      const res = await fetch("/api/public/admin/openf1-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-F1DL-Authorization": `Bearer ${token}` },
        body: JSON.stringify({ action, gpId: gp?.id, year: 2026 }),
      });
      const json = await res.json().catch(() => null);
      for (const line of json?.log ?? []) push(line);
      if (!res.ok || !json?.ok) throw new Error(json?.error ?? `Falha HTTP ${res.status}`);
      toast.success(action === "results" && gp ? `${gp.name}: pontos + preços aplicados` : "Sync concluído");
      qc.invalidateQueries();
    } catch (e: any) {
      push(`ERRO: ${e.message}`);
      toast.error(e.message);
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-5">
      <h1 className="font-display text-2xl font-bold">Sync OpenF1 & Automação</h1>

      <section className="rounded-xl border border-border bg-card p-4 space-y-3">
        <h2 className="font-bold">Ações rápidas</h2>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy} onClick={() => callSync("calendar")}>Sync calendário + sessions</Button>
          <Button size="sm" disabled={busy} onClick={() => callSync("drivers")}>Sync pilotos (fotos+nomes)</Button>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => callSync("close_market")}>Fechar mercado agora</Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Fonte: OpenF1. Agora o sync roda no servidor, com service role, retry contra rate limit, fallback quando grid/laps não existem e recomputação idempotente de pontos/valores.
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
              <Button size="sm" variant="outline" disabled={busy} onClick={() => callSync("results", g)}>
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
