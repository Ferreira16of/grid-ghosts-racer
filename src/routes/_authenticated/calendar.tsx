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
    queryFn: async () => {
      const { data } = await sb.from("gps").select("*").eq("season_id", 2026).order("round");
      return data ?? [];
    },
  });
  const now = Date.now();

  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl font-bold">Calendário 2026</h1>
      <div className="grid gap-3">
        {gps?.map((g) => {
          const past = g.race_at && new Date(g.race_at).getTime() < now;
          return (
            <Link key={g.id} to="/gp/$round" params={{ round: String(g.round) }}
              className={`rounded-xl border p-4 flex items-center justify-between gap-4 hover:bg-accent ${past ? "border-border/40 opacity-70" : "border-border"}`}>
              <div className="flex items-center gap-4">
                <div className="font-display text-3xl font-bold text-primary w-12 text-center">{g.round}</div>
                <div>
                  <div className="font-bold">{g.name}</div>
                  <div className="text-xs text-muted-foreground">{g.circuit_name} • {g.country}</div>
                </div>
              </div>
              <div className="text-right text-xs">
                <div className="text-muted-foreground">Race</div>
                <div className="font-semibold">{fmtDateTime(g.race_at)}</div>
                {past && <div className="text-primary mt-1">FINALIZADO</div>}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
