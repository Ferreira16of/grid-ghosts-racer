import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { sb } from "@/lib/sb";
import { useAuth, useMyProfile } from "@/lib/auth";
import { fmtMoney, fmtDateTime } from "@/lib/format";
import { DriverAvatar } from "@/components/DriverAvatar";
import { Trophy, Wallet, Flag, Users, Timer, TrendingUp, Award, ChevronRight } from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — F1 Draft" }] }),
  component: Dashboard,
});

function Countdown({ target }: { target: string | null | undefined }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!target) return <span className="font-mono">—</span>;
  const diff = new Date(target).getTime() - now;
  if (diff <= 0) return <span className="font-mono text-destructive">TRAVADO</span>;
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  return (
    <span className="font-mono font-bold tracking-tight">
      {d > 0 && <>{d}d </>}{String(h).padStart(2, "0")}:{String(m).padStart(2, "0")}:{String(s).padStart(2, "0")}
    </span>
  );
}

function Dashboard() {
  const { userId } = useAuth();
  const { data: profile } = useMyProfile(userId);

  const { data: nextGp } = useQuery({
    queryKey: ["next-gp"],
    queryFn: async () => (await sb.from("gps").select("*").gte("race_at", new Date().toISOString()).order("race_at").limit(1).maybeSingle()).data,
  });

  const { data: lastGp } = useQuery({
    queryKey: ["last-gp"],
    queryFn: async () => (await sb.from("gps").select("*").lt("race_at", new Date().toISOString()).order("race_at", { ascending: false }).limit(1).maybeSingle()).data,
  });

  const { data: leagues } = useQuery({
    queryKey: ["my-leagues", userId],
    enabled: !!userId,
    queryFn: async () => (await sb.from("league_members").select("league_id, total_points, leagues(*)").eq("user_id", userId!).order("total_points", { ascending: false })).data ?? [],
  });

  const { data: leaderboard } = useQuery({
    queryKey: ["global-leaderboard"],
    queryFn: async () => (await sb.from("profiles").select("handle, display_name, total_points").order("total_points", { ascending: false }).limit(10)).data ?? [],
  });

  const { data: myPick } = useQuery({
    queryKey: ["my-next-pick", userId, nextGp?.id],
    enabled: !!(userId && nextGp?.id),
    queryFn: async () => {
      const { data: oficial } = await sb.from("leagues").select("id").eq("slug", "oficial").maybeSingle();
      if (!oficial) return null;
      const { data } = await sb.from("gp_picks").select(`
        *,
        d1:drivers!gp_picks_driver1_id_fkey(id, last_name, headshot_url, teams(color_hex)),
        d2:drivers!gp_picks_driver2_id_fkey(id, last_name, headshot_url, teams(color_hex)),
        d3:drivers!gp_picks_driver3_id_fkey(id, last_name, headshot_url, teams(color_hex)),
        rr:drivers!gp_picks_reserve_driver_id_fkey(id, last_name, headshot_url, teams(color_hex)),
        team:teams(name, color_hex)
      `).eq("user_id", userId!).eq("gp_id", nextGp!.id).eq("league_id", oficial.id).maybeSingle();
      return data;
    },
  });

  const { data: topDrivers } = useQuery({
    queryKey: ["top-drivers"],
    queryFn: async () => (await sb.from("drivers").select("id, last_name, first_name, headshot_url, total_points, price, teams(short_code, color_hex)").eq("season_id", 2026).order("total_points", { ascending: false }).limit(5)).data ?? [],
  });

  const { data: myRankOficial } = useQuery({
    queryKey: ["my-rank-oficial", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data: oficial } = await sb.from("leagues").select("id").eq("slug", "oficial").maybeSingle();
      if (!oficial) return null;
      const { data: members } = await sb.from("league_members").select("user_id, total_points").eq("league_id", oficial.id).order("total_points", { ascending: false });
      if (!members) return null;
      const idx = members.findIndex(m => m.user_id === userId);
      return { rank: idx + 1, total: members.length, points: members[idx]?.total_points ?? 0 };
    },
  });

  return (
    <div className="space-y-5">
      {/* Header saudação */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold">Bem-vindo, @{profile?.handle}</h1>
          <p className="text-sm text-muted-foreground">Seu paddock, sua estratégia.</p>
        </div>
        <Link to="/leagues" className="hidden sm:inline-flex items-center gap-1 rounded-md border border-border px-3 py-2 text-sm hover:bg-accent">
          Explorar ligas <ChevronRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Stats compactos */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3">
        <Stat icon={Wallet} label="Budget" value={fmtMoney(profile?.budget_current ?? 0)} />
        <Stat icon={Trophy} label="Pontos" value={String(profile?.total_points ?? 0)} />
        <Stat icon={Award} label="Rank Oficial" value={myRankOficial ? `${myRankOficial.rank}º / ${myRankOficial.total}` : "—"} />
        <Stat icon={Users} label="Ligas" value={String(leagues?.length ?? 0)} />
      </div>

      {/* Próximo GP + countdown */}
      {nextGp && (
        <div className="rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/15 via-card to-transparent p-5 sm:p-6 relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-1 racing-stripe" />
          <div className="grid gap-4 md:grid-cols-[1fr_auto] items-center">
            <div>
              <div className="text-xs uppercase tracking-wider text-primary font-semibold flex items-center gap-2">
                <Flag className="h-3.5 w-3.5" /> Próximo GP • Round {nextGp.round}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1">{nextGp.name}</h2>
              <p className="text-sm text-muted-foreground">{nextGp.circuit_name} • {nextGp.country}</p>
              <div className="mt-3 flex items-center gap-2 text-sm">
                <Timer className="h-4 w-4 text-primary" />
                <span className="text-muted-foreground">Picks travam em</span>
                <Countdown target={nextGp.picks_lock_at} />
              </div>
            </div>
            <Link to="/gp/$round" params={{ round: String(nextGp.round) }}
              className="inline-flex items-center justify-center rounded-lg bg-primary px-6 py-3 text-sm font-bold text-primary-foreground hover:bg-primary/90 shadow-lg shadow-primary/20 w-full md:w-auto">
              {myPick ? "Editar time" : "Montar time"} <ChevronRight className="h-4 w-4 ml-1" />
            </Link>
          </div>

          {myPick && (
            <div className="mt-4 pt-4 border-t border-border/60">
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-2">Sua escalação atual</div>
              <div className="flex gap-2 overflow-x-auto no-scrollbar">
                {[myPick.d1, myPick.d2, myPick.d3, myPick.rr].filter(Boolean).map((d: any, i: number) => (
                  <div key={d.id} className="shrink-0 flex items-center gap-2 rounded-lg border border-border/60 bg-background/60 pr-3 pl-2 py-1.5">
                    <DriverAvatar url={d.headshot_url} name={d.last_name} color={d.teams?.color_hex} size={28} />
                    <div className="min-w-0">
                      <div className="text-[10px] text-muted-foreground">{i < 3 ? `T${i + 1}` : "R"}</div>
                      <div className="text-xs font-bold truncate">{d.last_name}</div>
                    </div>
                  </div>
                ))}
                {myPick.team && (
                  <div className="shrink-0 flex items-center gap-2 rounded-lg border border-border/60 bg-background/60 pr-3 pl-3 py-1.5" style={{ borderLeft: `4px solid ${myPick.team.color_hex}` }}>
                    <div>
                      <div className="text-[10px] text-muted-foreground">Escuderia</div>
                      <div className="text-xs font-bold truncate">{myPick.team.name}</div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-4">
        {/* Ligas */}
        <section className="rounded-xl border border-border bg-card p-4 lg:col-span-1">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display font-bold">Minhas ligas</h3>
            <Link to="/leagues" className="text-xs text-primary hover:underline">Ver todas</Link>
          </div>
          {leagues?.length ? (
            <ul className="space-y-2">
              {leagues.slice(0, 5).map((m: any) => (
                <li key={m.league_id}>
                  <Link to="/leagues/$slug" params={{ slug: m.leagues.slug }} className="flex justify-between items-center rounded-md border border-border/60 p-2.5 hover:bg-accent transition">
                    <span className="font-semibold text-sm truncate">
                      {m.leagues.name}{m.leagues.slug === "oficial" && <span className="ml-1 text-primary">⭐</span>}
                    </span>
                    <span className="text-xs text-muted-foreground font-mono">{m.total_points} pts</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nenhuma liga. <Link to="/leagues" className="text-primary font-semibold">Explorar →</Link></p>
          )}
        </section>

        {/* Top pilotos */}
        <section className="rounded-xl border border-border bg-card p-4 lg:col-span-1">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display font-bold flex items-center gap-1.5"><TrendingUp className="h-4 w-4 text-primary" /> Top pilotos</h3>
          </div>
          <ul className="space-y-1.5">
            {topDrivers?.map((d: any, i: number) => (
              <li key={d.id}>
                <Link to="/driver/$id" params={{ id: d.id }} className="flex items-center gap-2 rounded-md p-1.5 hover:bg-accent">
                  <span className="w-5 text-center text-xs text-muted-foreground">{i + 1}</span>
                  <DriverAvatar url={d.headshot_url} name={d.last_name} color={d.teams?.color_hex} size={30} />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold truncate">{d.last_name}</div>
                    <div className="text-[10px] text-muted-foreground">{d.teams?.short_code} • {fmtMoney(d.price)}</div>
                  </div>
                  <span className="text-sm font-mono font-bold">{d.total_points}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* Top global */}
        <section className="rounded-xl border border-border bg-card p-4 lg:col-span-1">
          <h3 className="font-display font-bold mb-3 flex items-center gap-1.5"><Trophy className="h-4 w-4 text-primary" /> Top 10 global</h3>
          <ol className="space-y-1">
            {leaderboard?.map((p: any, i: number) => (
              <li key={p.handle} className={`flex justify-between text-sm py-1.5 px-2 rounded ${p.handle === profile?.handle ? "bg-primary/10 border border-primary/30" : ""}`}>
                <span className="truncate">
                  <span className={`inline-block w-6 text-center text-xs ${i === 0 ? "text-yellow-500" : i === 1 ? "text-gray-400" : i === 2 ? "text-amber-700" : "text-muted-foreground"}`}>{i + 1}</span>
                  @{p.handle}
                </span>
                <span className="font-mono font-semibold">{p.total_points}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {/* Último GP */}
      {lastGp && (
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground">Última corrida</div>
              <div className="font-display font-bold text-lg">R{lastGp.round} — {lastGp.name}</div>
              <div className="text-xs text-muted-foreground">{fmtDateTime(lastGp.race_at)}</div>
            </div>
            <Link to="/calendar" className="text-sm text-primary hover:underline">Calendário →</Link>
          </div>
        </section>
      )}
    </div>
  );
}

function Stat({ icon: Icon, label, value }: any) {
  return (
    <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
      <Icon className="h-4 w-4 sm:h-5 sm:w-5 text-primary mb-1.5" />
      <div className="text-[10px] sm:text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="font-display text-base sm:text-xl font-bold mt-0.5 truncate">{value}</div>
    </div>
  );
}
