import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { sb } from "@/lib/sb";
import { fmtDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/calendar")({
  head: () => ({ meta: [{ title: "Calendário 2026" }] }),
  component: CalendarPage,
});

function CalendarPage() {
  const { data: gps } = useQuery({
    queryKey: ["all-gps"],
    queryFn: async () => (await sb.from("gps").select("*, sessions(kind, starts_at)").eq("season_id", 2026).order("round")).data ?? [],
  });
  const now = Date.now();

  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl sm:text-3xl font-bold">Calendário 2026</h1>
      <div className="grid gap-3">
        {gps?.map((g: any) => {
          const past = g.race_at && new Date(g.race_at).getTime() < now;
          const sess: any[] = g.sessions ?? [];
          const quali = sess.find(s => s.kind === "quali");
          const sprint = sess.find(s => s.kind === "sprint");
          const sprintQuali = sess.find(s => s.kind === "sprint_quali");
          const hasSprint = !!sprint;

          return (
            <Link key={g.id} to="/gp/$round" params={{ round: String(g.round) }}
              className={`rounded-xl border p-3 sm:p-4 hover:bg-accent transition ${past ? "border-border/40 opacity-70" : "border-border"}`}>
              <div className="flex items-start gap-3 sm:gap-4">
                <div className="font-display text-2xl sm:text-3xl font-bold text-primary w-10 sm:w-12 text-center shrink-0">R{g.round}</div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="font-bold text-sm sm:text-base">{g.name}</div>
                    {hasSprint && <span className="rounded bg-yellow-500/20 text-yellow-500 px-1.5 py-0.5 text-[10px] font-bold uppercase">Sprint</span>}
                    {past && <span className="rounded bg-primary/20 text-primary px-1.5 py-0.5 text-[10px] font-bold uppercase">Finalizado</span>}
                  </div>
                  <div className="text-xs text-muted-foreground">{g.circuit_name} • {g.country}</div>

                  <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-1 text-xs">
                    {sprintQuali && <SessionRow label="Sprint Quali" at={sprintQuali.starts_at} />}
                    {sprint && <SessionRow label="Sprint" at={sprint.starts_at} />}
                    {quali && <SessionRow label="Qualifying" at={quali.starts_at} />}
                    <SessionRow label="Race" at={g.race_at} bold />
                  </div>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function SessionRow({ label, at, bold }: { label: string; at: string | null; bold?: boolean }) {
  return (
    <div className="flex justify-between gap-2 border-t border-border/30 pt-1 sm:border-none sm:pt-0">
      <span className="text-muted-foreground">{label}</span>
      <span className={bold ? "font-semibold" : ""}>{at ? fmtDateTime(at) : "—"}</span>
    </div>
  );
}
