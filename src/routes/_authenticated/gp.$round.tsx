import { createFileRoute, useParams } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { sb } from "@/lib/sb";
import { useAuth, useMyProfile } from "@/lib/auth";
import { fmtMoney, fmtDateTime } from "@/lib/format";
import { toast } from "sonner";
import { DriverAvatar } from "@/components/DriverAvatar";

export const Route = createFileRoute("/_authenticated/gp/$round")({
  head: () => ({ meta: [{ title: "GP — Montar time" }] }),
  component: GpPage,
});

function GpPage() {
  const { round } = useParams({ from: "/_authenticated/gp/$round" });
  const { userId } = useAuth();
  const { data: profile } = useMyProfile(userId);
  const qc = useQueryClient();

  const { data: gp } = useQuery({
    queryKey: ["gp", round],
    queryFn: async () => (await sb.from("gps").select("*").eq("season_id", 2026).eq("round", Number(round)).maybeSingle()).data,
  });
  const { data: drivers } = useQuery({
    queryKey: ["drivers-2026"],
    queryFn: async () => (await sb.from("drivers").select("*, teams(name,short_code,color_hex)").eq("season_id", 2026).order("price", { ascending: false })).data ?? [],
  });
  const { data: teams } = useQuery({
    queryKey: ["teams-2026"],
    queryFn: async () => (await sb.from("teams").select("*").eq("season_id", 2026).order("price", { ascending: false })).data ?? [],
  });
  const { data: myLeagues } = useQuery({
    queryKey: ["my-leagues-pick", userId],
    enabled: !!userId,
    queryFn: async () => (await sb.from("league_members").select("league_id, leagues(name,slug)").eq("user_id", userId!)).data ?? [],
  });

  const [leagueId, setLeagueId] = useState<string>("");
  useEffect(() => { if (!leagueId && myLeagues?.[0]) setLeagueId(myLeagues[0].league_id); }, [myLeagues, leagueId]);

  const { data: existingPick } = useQuery({
    queryKey: ["pick", userId, leagueId, gp?.id],
    enabled: !!(userId && leagueId && gp?.id),
    queryFn: async () => (await sb.from("gp_picks").select("*").eq("user_id", userId!).eq("league_id", leagueId).eq("gp_id", gp!.id).maybeSingle()).data,
  });

  const [picks, setPicks] = useState<{ d1?: string; d2?: string; d3?: string; reserve?: string; team?: string }>({});
  useEffect(() => {
    if (existingPick) setPicks({ d1: existingPick.driver1_id, d2: existingPick.driver2_id, d3: existingPick.driver3_id, reserve: existingPick.reserve_driver_id, team: existingPick.team_id });
  }, [existingPick]);

  const selectedDrivers = useMemo(() => [picks.d1, picks.d2, picks.d3].filter(Boolean) as string[], [picks]);
  const selTeam = teams?.find(t => t.id === picks.team);
  const selDriverObjs = drivers?.filter(d => selectedDrivers.includes(d.id)) ?? [];
  const selReserve = drivers?.find(d => d.id === picks.reserve);
  const cheapestSelected = selDriverObjs.length ? Math.min(...selDriverObjs.map(d => d.price)) : Infinity;
  const budgetUsed = selDriverObjs.reduce((s, d) => s + d.price, 0) + (selTeam?.price ?? 0);
  const overBudget = budgetUsed > (profile?.budget_initial ?? 100000000);
  const reserveValid = !selReserve || selReserve.price < cheapestSelected;
  const isLocked = !!existingPick?.locked || (gp?.picks_lock_at && new Date(gp.picks_lock_at).getTime() < Date.now());
  const ready = picks.d1 && picks.d2 && picks.d3 && picks.reserve && picks.team && !overBudget && reserveValid && leagueId && !isLocked;

  function pickDriver(d: any) {
    if (isLocked) return;
    setPicks(p => {
      // remove if already there
      if (p.d1 === d.id) return { ...p, d1: undefined };
      if (p.d2 === d.id) return { ...p, d2: undefined };
      if (p.d3 === d.id) return { ...p, d3: undefined };
      if (p.reserve === d.id) return { ...p, reserve: undefined };
      // add to first empty slot among d1-d3
      if (!p.d1) return { ...p, d1: d.id };
      if (!p.d2) return { ...p, d2: d.id };
      if (!p.d3) return { ...p, d3: d.id };
      // else set as reserve
      return { ...p, reserve: d.id };
    });
  }

  async function save() {
    if (!ready || !gp) return;
    const row = {
      user_id: userId, league_id: leagueId, gp_id: gp.id,
      driver1_id: picks.d1, driver2_id: picks.d2, driver3_id: picks.d3,
      reserve_driver_id: picks.reserve, team_id: picks.team,
      budget_used: budgetUsed, locked: false,
    };
    const { error } = await sb.from("gp_picks").upsert(row, { onConflict: "user_id,league_id,gp_id" });
    if (error) toast.error(error.message);
    else { toast.success("Time salvo!"); qc.invalidateQueries({ queryKey: ["pick"] }); }
  }

  if (!gp) return <div className="text-muted-foreground">Carregando GP…</div>;

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-primary/30 bg-gradient-to-br from-primary/10 to-transparent p-5">
        <div className="text-xs uppercase tracking-wider text-primary font-semibold">Round {gp.round}</div>
        <h1 className="font-display text-2xl font-bold mt-1">{gp.name}</h1>
        <p className="text-sm text-muted-foreground">{gp.circuit_name} • Picks travam em {fmtDateTime(gp.picks_lock_at)}</p>
        {isLocked && <div className="mt-2 inline-flex rounded bg-destructive/20 px-2 py-0.5 text-xs font-semibold text-destructive">PICKS TRAVADOS</div>}
      </div>

      <div className="rounded-xl border border-border bg-card p-4">
        <label className="text-xs uppercase tracking-wider text-muted-foreground">Liga</label>
        <select value={leagueId} onChange={e => setLeagueId(e.target.value)} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
          <option value="">— Selecione uma liga —</option>
          {myLeagues?.map((l: any) => <option key={l.league_id} value={l.league_id}>{l.leagues.name}</option>)}
        </select>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Mini label="Budget usado" value={fmtMoney(budgetUsed)} bad={overBudget} />
        <Mini label="Restante" value={fmtMoney((profile?.budget_initial ?? 100000000) - budgetUsed)} />
        <Mini label="Reserva válida?" value={reserveValid ? "OK" : "Mais caro!"} bad={!reserveValid} />
        <Mini label="Status" value={ready ? "Pronto" : "Incompleto"} bad={!ready && !isLocked} />
      </div>

      <button onClick={save} disabled={!ready} className="w-full rounded-md bg-primary py-3 font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-40">
        {existingPick ? "ATUALIZAR TIME" : "SALVAR TIME"}
      </button>

      {/* Teams */}
      <section>
        <h2 className="font-display text-lg font-bold mb-2">Escuderia</h2>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          {teams?.map(t => (
            <button key={t.id} disabled={isLocked} onClick={() => setPicks(p => ({ ...p, team: p.team === t.id ? undefined : t.id }))}
              className={`rounded-lg border-2 p-3 text-left transition ${picks.team === t.id ? "border-primary bg-primary/10" : "border-border bg-card hover:border-border/80"}`}
              style={{ borderLeftColor: t.color_hex, borderLeftWidth: 4 }}>
              <div className="font-semibold text-sm">{t.name}</div>
              <div className="text-xs text-muted-foreground">{fmtMoney(t.price)}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Drivers */}
      <section>
        <h2 className="font-display text-lg font-bold mb-2">Pilotos — escolha 3 + 1 reserva</h2>
        <p className="text-xs text-muted-foreground mb-3">Clique pra adicionar. 3 primeiros = titulares. 4º = reserva (precisa ser mais barato que o titular mais barato).</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {drivers?.map(d => {
            const slot = picks.d1 === d.id ? "1" : picks.d2 === d.id ? "2" : picks.d3 === d.id ? "3" : picks.reserve === d.id ? "R" : null;
            return (
              <button key={d.id} disabled={isLocked} onClick={() => pickDriver(d)}
                className={`rounded-lg border-2 p-3 text-left flex items-center gap-3 transition ${slot ? "border-primary bg-primary/10" : "border-border bg-card hover:border-border/80"}`}
                style={{ borderLeftColor: (d as any).teams?.color_hex || "#888", borderLeftWidth: 4 }}>
                <DriverAvatar url={(d as any).headshot_url} name={d.last_name} color={(d as any).teams?.color_hex} size={44} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm truncate">#{d.number} {d.first_name} <span className="font-bold">{d.last_name}</span></div>
                  <div className="text-xs text-muted-foreground">{(d as any).teams?.short_code} • {fmtMoney(d.price)}</div>
                </div>
                {slot && <div className="rounded bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground shrink-0">{slot}</div>}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function Mini({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
  return (
    <div className={`rounded-lg border p-3 ${bad ? "border-destructive bg-destructive/10" : "border-border bg-card"}`}>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="font-display font-bold mt-0.5">{value}</div>
    </div>
  );
}
