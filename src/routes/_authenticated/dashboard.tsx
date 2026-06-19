import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { sb } from "@/lib/sb";
import { useAuth, useMyProfile } from "@/lib/auth";
import { fmtMoney, fmtDateTime } from "@/lib/format";
import { Trophy, Wallet, Flag, Users } from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — F1 Draft" }] }),
  component: Dashboard,
});

function Dashboard() {
  const { userId } = useAuth();
  const { data: profile } = useMyProfile(userId);

  const { data: nextGp } = useQuery({
    queryKey: ["next-gp"],
    queryFn: async () => {
      const { data } = await sb.from("gps").select("*").gte("race_at", new Date().toISOString()).order("race_at").limit(1).maybeSingle();
      return data;
    },
  });

  const { data: leagues } = useQuery({
    queryKey: ["my-leagues", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data } = await sb.from("league_members").select("league_id, total_points, leagues(*)").eq("user_id", userId!);
      return data ?? [];
    },
  });

  const { data: leaderboard } = useQuery({
    queryKey: ["global-leaderboard"],
    queryFn: async () => {
      const { data } = await sb.from("profiles").select("handle, display_name, total_points").order("total_points", { ascending: false }).limit(10);
      return data ?? [];
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">Bem-vindo, @{profile?.handle}</h1>
        <p className="text-sm text-muted-foreground">Seu paddock, seus pontos, sua estratégia.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat icon={Wallet} label="Budget" value={fmtMoney(profile?.budget_current ?? 0)} />
        <Stat icon={Trophy} label="Pontos" value={String(profile?.total_points ?? 0)} />
        <Stat icon={Users} label="Ligas" value={String(leagues?.length ?? 0)} />
        <Stat icon={Flag} label="Próx. GP" value={nextGp?.short_name ?? "—"} />
      </div>

      {nextGp && (
        <Link to="/gp/$round" params={{ round: String(nextGp.round) }} className="block rounded-xl border border-primary/30 bg-gradient-to-br from-primary/10 to-transparent p-6 hover:border-primary transition">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <div className="text-xs uppercase tracking-wider text-primary font-semibold">Próximo GP — Round {nextGp.round}</div>
              <h2 className="font-display text-2xl font-bold mt-1">{nextGp.name}</h2>
              <p className="text-sm text-muted-foreground">{nextGp.circuit_name} • {nextGp.country}</p>
            </div>
            <div className="text-right">
              <div className="text-xs text-muted-foreground">Picks travam em</div>
              <div className="font-semibold">{fmtDateTime(nextGp.picks_lock_at)}</div>
              <div className="mt-2 inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">Montar time →</div>
            </div>
          </div>
        </Link>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        <section className="rounded-xl border border-border bg-card p-5">
          <h3 className="font-display text-lg font-bold mb-3">Minhas ligas</h3>
          {leagues?.length ? (
            <ul className="space-y-2">
              {leagues.map((m: any) => (
                <li key={m.league_id}>
                  <Link to="/leagues/$slug" params={{ slug: m.leagues.slug }} className="flex justify-between items-center rounded-md border border-border/60 p-3 hover:bg-accent">
                    <span className="font-semibold">{m.leagues.name}</span>
                    <span className="text-sm text-muted-foreground">{m.total_points} pts</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Você ainda não está em nenhuma liga. <Link to="/leagues" className="text-primary font-semibold">Explorar ligas →</Link></p>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card p-5">
          <h3 className="font-display text-lg font-bold mb-3">Top 10 global</h3>
          <ol className="space-y-1">
            {leaderboard?.map((p, i) => (
              <li key={p.handle} className="flex justify-between text-sm py-1 border-b border-border/40 last:border-0">
                <span><span className="text-muted-foreground w-6 inline-block">{i + 1}.</span> @{p.handle}</span>
                <span className="font-semibold">{p.total_points}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value }: any) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <Icon className="h-5 w-5 text-primary mb-2" />
      <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="font-display text-xl font-bold mt-1">{value}</div>
    </div>
  );
}
