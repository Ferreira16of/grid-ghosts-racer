import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { sb } from "@/lib/sb";
import { fmtDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/audit")({ component: AdminAudit });

function AdminAudit() {
  const { data: jobs } = useQuery({ queryKey: ["sync-jobs"], queryFn: async () => (await sb.from("sync_jobs").select("*").order("started_at", { ascending: false }).limit(50)).data ?? [] });
  const { data: log } = useQuery({ queryKey: ["audit-log"], queryFn: async () => (await sb.from("audit_log").select("*").order("created_at", { ascending: false }).limit(50)).data ?? [] });
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Sync & Audit</h1>
      <section>
        <h2 className="font-bold mb-2">Jobs de sync</h2>
        <div className="rounded-xl border border-border bg-card divide-y divide-border">
          {jobs?.length ? jobs.map(j => (
            <div key={j.id} className="p-3 flex justify-between text-sm">
              <span>{j.kind} — <span className={j.status === "error" ? "text-destructive" : j.status === "success" ? "text-primary" : ""}>{j.status}</span></span>
              <span className="text-xs text-muted-foreground">{fmtDateTime(j.started_at)}</span>
            </div>
          )) : <div className="p-3 text-sm text-muted-foreground">Nenhum job ainda.</div>}
        </div>
      </section>
      <section>
        <h2 className="font-bold mb-2">Audit log</h2>
        <div className="rounded-xl border border-border bg-card divide-y divide-border">
          {log?.length ? log.map(l => (
            <div key={l.id} className="p-3 text-sm flex justify-between">
              <span>{l.action} {l.target_table && `→ ${l.target_table}`}</span>
              <span className="text-xs text-muted-foreground">{fmtDateTime(l.created_at)}</span>
            </div>
          )) : <div className="p-3 text-sm text-muted-foreground">Vazio.</div>}
        </div>
      </section>
    </div>
  );
}
