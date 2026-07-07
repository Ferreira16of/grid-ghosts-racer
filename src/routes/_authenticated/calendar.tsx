import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { sb } from "@/lib/sb";
import { fmtDateTime } from "@/lib/format";
import { Flag, Lock, Eye, ChevronRight } from "lucide-react";

export const Route = createFileRoute("/_authenticated/calendar")({
  head: () => ({ meta: [{ title: "Calendário 2026 — F1 Draft" }] }),
  component: CalendarPage,
});

function CalendarPage() {
  const { data: gps } = useQuery({
    queryKey: ["all-gps"],
    queryFn: async () => (await sb.from("gps").select("*, sessions(kind, starts_at)").eq("season_id", 2026).order("round")).data ?? [],
  });
  const now = Date.now();

  // "Corrida atual/próxima" = primeiro GP cujo race_at é no futuro.
  const nextIdx = (gps ?? []).findIndex((g: any) => g.race_at && new Date(g.race_at).getTime() >= now);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold">Calendário 2026</h1>
        <p className="text-xs text-muted-foreground mt-1">
          Só a próxima corrida pode ser escalada. Corridas já disputadas ficam disponíveis para consulta.
          As demais aparecem quando chegar a vez.
        </p>
      </div>
      <div className="grid gap-3">
        {gps?.map((g: any, idx: number) => {
          const past = g.race_at && new Date(g.race_at).getTime() < now;
          const isNext = idx === nextIdx;
          const isFutureLocked = !past && !isNext;
          // Se é longe no futuro (nem é a próxima), esconde por completo
          if (isFutureLocked) return null;

          const sess: any[] = g.sessions ?? [];
          const quali = sess.find(s => s.kind === "quali");
          const sprint = sess.find(s => s.kind === "sprint");
          const sprintQuali = sess.find(s => s.kind === "sprint_quali");
          const hasSprint = !!sprint;

          const Wrapper = ({ children }: any) =>
            isNext || past ? (
              <Link
                to="/gp/$round"
                params={{ round: String(g.round) }}
                className={`block rounded-xl border p-3 sm:p-4 transition active:scale-[0.99] hover:bg-accent ${
                  isNext ? "border-primary/60 bg-primary/5 ring-1 ring-primary/30" : "border-border/50 opacity-90"
                }`}
              >
                {children}
              </Link>
            ) : (
              <div className="rounded-xl border border-border/40 p-3 sm:p-4 opacity-60">{children}</div>
            );

          return (
            <Wrapper key={g.id}>
              <div className="flex items-start gap-3 sm:gap-4">
                <div className={`font-display text-2xl sm:text-3xl font-bold w-10 sm:w-12 text-center shrink-0 ${isNext ? "text-primary" : "text-muted-foreground"}`}>R{g.round}</div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="font-bold text-sm sm:text-base truncate">{g.name}</div>
                    {hasSprint && <span className="rounded bg-yellow-500/20 text-yellow-500 px-1.5 py-0.5 text-[10px] font-bold uppercase">Sprint</span>}
                    {isNext && <span className="inline-flex items-center gap-1 rounded bg-primary/20 text-primary px-1.5 py-0.5 text-[10px] font-bold uppercase"><Flag className="h-3 w-3" /> Próxima</span>}
                    {past && <span className="inline-flex items-center gap-1 rounded bg-muted text-muted-foreground px-1.5 py-0.5 text-[10px] font-bold uppercase"><Eye className="h-3 w-3" /> Finalizada</span>}
                  </div>
                  <div className="text-xs text-muted-foreground">{g.circuit_name} • {g.country}</div>

                  <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-1 text-xs">
                    {sprintQuali && <SessionRow label="Sprint Quali" at={sprintQuali.starts_at} />}
                    {sprint && <SessionRow label="Sprint" at={sprint.starts_at} />}
                    {quali && <SessionRow label="Qualifying" at={quali.starts_at} />}
                    <SessionRow label="Race" at={g.race_at} bold />
                  </div>
                </div>
                {(isNext || past) && (
                  <ChevronRight className="h-4 w-4 text-muted-foreground self-center shrink-0" />
                )}
              </div>
            </Wrapper>
          );
        })}

        {gps && nextIdx >= 0 && nextIdx + 1 < gps.length && (
          <div className="rounded-xl border border-dashed border-border/60 p-4 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
            <Lock className="h-3.5 w-3.5" />
            Mais {gps.length - nextIdx - 1} corrida(s) neste calendário — liberam quando chegar a vez.
          </div>
        )}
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
