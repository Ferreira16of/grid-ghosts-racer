import { createFileRoute, useParams } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { sb } from "@/lib/sb";
import { useAuth, useMyProfile } from "@/lib/auth";
import { fmtMoney, fmtDateTime } from "@/lib/format";
import { toast } from "sonner";
import { DriverAvatar } from "@/components/DriverAvatar";
import { X, User2, Shield, Search, Check, AlertTriangle, Loader2, Lock } from "lucide-react";
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/gp/$round")({
  head: () => ({ meta: [{ title: "Escalação — F1 Draft" }] }),
  component: GpPage,
});

type Slot = "d1" | "d2" | "d3" | "reserve";
type Tab = "drivers" | "team";

const BUDGET_INITIAL_DEFAULT = 100_000_000;

function GpPage() {
  const { round } = useParams({ from: "/_authenticated/gp/$round" });
  const { userId } = useAuth();
  const { data: profile } = useMyProfile(userId);
  const qc = useQueryClient();

  const { data: gp } = useQuery({
    queryKey: ["gp", round],
    queryFn: async () => (await sb.from("gps").select("*").eq("season_id", 2026).eq("round", Number(round)).maybeSingle()).data,
  });
  const { data: nextGp } = useQuery({
    queryKey: ["next-gp-any"],
    queryFn: async () => (await sb.from("gps").select("id, round, name, race_at").eq("season_id", 2026).gte("race_at", new Date().toISOString()).order("race_at").limit(1).maybeSingle()).data,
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
  useEffect(() => {
    if (leagueId || !myLeagues?.length) return;
    const oficial = myLeagues.find((l: any) => l.leagues?.slug === "oficial");
    setLeagueId((oficial ?? myLeagues[0]).league_id);
  }, [myLeagues, leagueId]);

  const { data: existingPick } = useQuery({
    queryKey: ["pick", userId, leagueId, gp?.id],
    enabled: !!(userId && leagueId && gp?.id),
    queryFn: async () => (await sb.from("gp_picks").select("*").eq("user_id", userId!).eq("league_id", leagueId).eq("gp_id", gp!.id).maybeSingle()).data,
  });

  const [picks, setPicks] = useState<{ d1?: string; d2?: string; d3?: string; reserve?: string; team?: string }>({});
  const [activeSlot, setActiveSlot] = useState<Slot>("d1");
  const [tab, setTab] = useState<Tab>("drivers");
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (existingPick) setPicks({ d1: existingPick.driver1_id, d2: existingPick.driver2_id, d3: existingPick.driver3_id, reserve: existingPick.reserve_driver_id, team: existingPick.team_id });
  }, [existingPick]);

  const driverById = useMemo(() => new Map((drivers ?? []).map(d => [d.id, d])), [drivers]);
  const selDrivers = [picks.d1, picks.d2, picks.d3].map(id => id ? driverById.get(id) : null);
  const titulares = selDrivers.filter(Boolean) as any[];
  const selReserve = picks.reserve ? driverById.get(picks.reserve) : null;
  const selTeam = teams?.find(t => t.id === picks.team);

  const cheapestTitular = titulares.length ? Math.min(...titulares.map(d => d.price)) : Infinity;
  const budgetInitial = profile?.budget_initial ?? BUDGET_INITIAL_DEFAULT;

  // Reserve NÃO conta no budget. Só titulares + escuderia.
  const budgetUsed = titulares.reduce((s, d) => s + d.price, 0) + (selTeam?.price ?? 0);
  const budgetRemaining = budgetInitial - budgetUsed;
  const overBudget = budgetUsed > budgetInitial;
  const reserveInvalid = !!(selReserve && titulares.length === 3 && selReserve.price >= cheapestTitular);

  const isLocked = !!existingPick?.locked || !!(gp?.picks_lock_at && new Date(gp.picks_lock_at).getTime() < Date.now());
  const complete = !!(picks.d1 && picks.d2 && picks.d3 && picks.reserve && picks.team);
  const ready = complete && !overBudget && !reserveInvalid && leagueId && !isLocked;

  function clearSlot(slot: Slot) {
    if (isLocked) return;
    setPicks(p => ({ ...p, [slot]: undefined }));
    setActiveSlot(slot);
    setTab("drivers");
  }

  // Preço "hipotético" se o piloto d for atribuído ao activeSlot atual
  function budgetIfPick(d: any): number {
    if (activeSlot === "reserve") return budgetUsed; // reserva não conta
    const currentInSlot = (picks as any)[activeSlot] as string | undefined;
    const currentPrice = currentInSlot ? (driverById.get(currentInSlot)?.price ?? 0) : 0;
    return budgetUsed - currentPrice + d.price;
  }
  function budgetIfTeam(t: any): number {
    const currentPrice = selTeam?.price ?? 0;
    return budgetUsed - currentPrice + t.price;
  }

  function driverBlocked(d: any): { blocked: boolean; reason?: string } {
    if (isLocked) return { blocked: true };
    const alreadyIn = [picks.d1, picks.d2, picks.d3, picks.reserve].includes(d.id);
    if (alreadyIn) return { blocked: false };
    if (activeSlot === "reserve") {
      // Reserva: precisa ser mais barato que o titular mais barato (quando já houver 3)
      if (titulares.length === 3 && d.price >= cheapestTitular) {
        return { blocked: true, reason: `Mais caro que titular (${fmtMoney(cheapestTitular)})` };
      }
      return { blocked: false };
    }
    // Titular: bloqueia se estoura o budget
    if (budgetIfPick(d) > budgetInitial) {
      return { blocked: true, reason: "Estoura o budget" };
    }
    // Titular: se houver reserva, precisa ser mais caro que ela
    if (selReserve && d.price <= selReserve.price) {
      return { blocked: true, reason: `Mais barato que reserva (${fmtMoney(selReserve.price)})` };
    }
    return { blocked: false };
  }

  function teamBlocked(t: any): { blocked: boolean; reason?: string } {
    if (isLocked) return { blocked: true };
    if (t.id === picks.team) return { blocked: false };
    if (budgetIfTeam(t) > budgetInitial) return { blocked: true, reason: "Estoura o budget" };
    return { blocked: false };
  }

  function pickDriver(d: any) {
    if (isLocked) return;
    const currentSlot = (["d1", "d2", "d3", "reserve"] as Slot[]).find(s => (picks as any)[s] === d.id);
    if (currentSlot) return clearSlot(currentSlot);
    if ([picks.d1, picks.d2, picks.d3, picks.reserve].includes(d.id)) return;
    const { blocked, reason } = driverBlocked(d);
    if (blocked && reason) { toast.error(reason); return; }
    setPicks(p => {
      const next = { ...p, [activeSlot]: d.id };
      const order: Slot[] = ["d1", "d2", "d3", "reserve"];
      const nextEmpty = order.find(s => !(next as any)[s]);
      if (nextEmpty) setActiveSlot(nextEmpty);
      else setTab("team");
      return next;
    });
  }

  function pickTeam(t: any) {
    if (isLocked) return;
    if (t.id === picks.team) { setPicks(p => ({ ...p, team: undefined })); return; }
    const { blocked, reason } = teamBlocked(t);
    if (blocked && reason) { toast.error(reason); return; }
    setPicks(p => ({ ...p, team: t.id }));
  }

  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  async function save() {
    if (!ready || !gp || saving) return;
    setSaving(true);
    const row = {
      user_id: userId, league_id: leagueId, gp_id: gp.id,
      driver1_id: picks.d1, driver2_id: picks.d2, driver3_id: picks.d3,
      reserve_driver_id: picks.reserve, team_id: picks.team,
      budget_used: budgetUsed, locked: false,
    };
    const { error } = await sb.from("gp_picks").upsert(row, { onConflict: "user_id,league_id,gp_id" });
    setSaving(false);
    if (error) toast.error(error.message);
    else {
      toast.success("Time salvo!");
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 1600);
      qc.invalidateQueries({ queryKey: ["pick"] });
      qc.invalidateQueries({ queryKey: ["my-next-pick"] });
    }
  }

  if (!gp) return <div className="text-muted-foreground animate-pulse">Carregando GP…</div>;

  const raceTime = gp.race_at ? new Date(gp.race_at).getTime() : null;
  const isPast = !!(raceTime && raceTime < Date.now());
  const isNext = !!(nextGp && nextGp.id === gp.id);
  const isFutureNotNext = !isPast && !isNext;

  // GP futuro que ainda não é o próximo: bloqueia escalação
  if (isFutureNotNext) {
    return (
      <div className="max-w-lg mx-auto rounded-2xl border border-border bg-card p-6 sm:p-8 text-center space-y-3">
        <div className="mx-auto h-12 w-12 rounded-full bg-primary/10 grid place-items-center">
          <Lock className="h-6 w-6 text-primary" />
        </div>
        <h1 className="font-display text-xl sm:text-2xl font-bold">R{gp.round} — {gp.name}</h1>
        <p className="text-sm text-muted-foreground">
          Ainda não é a vez desta corrida. Você só pode escalar a <strong>próxima</strong> corrida do calendário,
          usando os valores atualizados após o último GP.
        </p>
        {nextGp && (
          <Link to="/gp/$round" params={{ round: String(nextGp.round) }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90 shadow-lg shadow-primary/20 transition active:scale-95">
            Ir para R{nextGp.round} — {nextGp.name}
          </Link>
        )}
        <div>
          <Link to="/calendar" className="text-xs text-muted-foreground hover:text-foreground">← Voltar ao calendário</Link>
        </div>
      </div>
    );
  }

  const filteredDrivers = (drivers ?? []).filter((d: any) => {
    if (!query) return true;
    const q = query.toLowerCase();
    return `${d.first_name} ${d.last_name} ${d.short_code} ${d.teams?.name ?? ""}`.toLowerCase().includes(q);
  });

  const budgetPct = Math.min(100, (budgetUsed / budgetInitial) * 100);

  return (
    <div className="space-y-4 pb-24">
      {/* Cabeçalho do GP */}
      <div className="rounded-xl border border-primary/30 bg-gradient-to-br from-primary/10 to-transparent p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <div className="text-xs uppercase tracking-wider text-primary font-semibold">Round {gp.round}</div>
            <h1 className="font-display text-xl sm:text-2xl font-bold mt-1">{gp.name}</h1>
            <p className="text-xs sm:text-sm text-muted-foreground">{gp.circuit_name} • Trava em {fmtDateTime(gp.picks_lock_at)}</p>
          </div>
          {isLocked ? (
            <span className="rounded bg-destructive/20 px-2 py-1 text-xs font-bold text-destructive">TRAVADO</span>
          ) : ready ? (
            <span className="inline-flex items-center gap-1 rounded bg-primary/20 px-2 py-1 text-xs font-bold text-primary"><Check className="h-3 w-3" /> PRONTO</span>
          ) : null}
        </div>
      </div>

      {/* Barra de budget sticky */}
      <div className="sticky top-14 z-30 -mx-3 sm:-mx-6 px-3 sm:px-6 py-3 bg-background/95 backdrop-blur border-b border-border">
        <div className="flex items-center justify-between text-xs mb-1.5">
          <span className="text-muted-foreground">Orçamento (reserva não conta)</span>
          <span className={`font-mono font-bold ${overBudget ? "text-destructive" : "text-foreground"}`}>
            {fmtMoney(budgetUsed)} / {fmtMoney(budgetInitial)}
          </span>
        </div>
        <div className="h-2 rounded-full bg-muted overflow-hidden">
          <div className={`h-full transition-all ${overBudget ? "bg-destructive" : budgetPct > 90 ? "bg-yellow-500" : "bg-primary"}`} style={{ width: `${budgetPct}%` }} />
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
          <span>Restante: <span className={`font-mono font-semibold ${budgetRemaining < 0 ? "text-destructive" : "text-foreground"}`}>{fmtMoney(budgetRemaining)}</span></span>
          {reserveInvalid && <span className="inline-flex items-center gap-1 text-destructive"><AlertTriangle className="h-3 w-3" /> Reserva ≥ titular mais barato</span>}
        </div>
      </div>

      {/* Liga */}
      <div className="rounded-xl border border-border bg-card p-3">
        <label className="text-[10px] uppercase tracking-wider text-muted-foreground">Liga</label>
        <select value={leagueId} onChange={e => setLeagueId(e.target.value)} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
          {myLeagues?.map((l: any) => (
            <option key={l.league_id} value={l.league_id}>
              {l.leagues.name}{l.leagues.slug === "oficial" ? " ⭐" : ""}
            </option>
          ))}
        </select>
      </div>

      {/* Slots */}
      <section className="rounded-xl border border-border bg-card p-3 sm:p-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <SlotCard label="Titular 1" slot="d1" active={activeSlot === "d1" && tab === "drivers"} driver={selDrivers[0]} onSelect={() => { setActiveSlot("d1"); setTab("drivers"); }} onClear={() => clearSlot("d1")} icon={User2} />
          <SlotCard label="Titular 2" slot="d2" active={activeSlot === "d2" && tab === "drivers"} driver={selDrivers[1]} onSelect={() => { setActiveSlot("d2"); setTab("drivers"); }} onClear={() => clearSlot("d2")} icon={User2} />
          <SlotCard label="Titular 3" slot="d3" active={activeSlot === "d3" && tab === "drivers"} driver={selDrivers[2]} onSelect={() => { setActiveSlot("d3"); setTab("drivers"); }} onClear={() => clearSlot("d3")} icon={User2} />
          <SlotCard label="Reserva" slot="reserve" active={activeSlot === "reserve" && tab === "drivers"} driver={selReserve} onSelect={() => { setActiveSlot("reserve"); setTab("drivers"); }} onClear={() => clearSlot("reserve")} icon={Shield} accent hint="metade dos pontos" />
          <TeamSlotCard label="Escuderia" team={selTeam} active={tab === "team"} onSelect={() => setTab("team")} onClear={() => setPicks(p => ({ ...p, team: undefined }))} />
        </div>
      </section>

      {/* Tabs */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="flex border-b border-border">
          <button onClick={() => setTab("drivers")} className={`flex-1 py-2.5 text-sm font-semibold ${tab === "drivers" ? "bg-primary/10 text-primary border-b-2 border-primary" : "text-muted-foreground hover:bg-accent"}`}>
            Pilotos {activeSlot === "reserve" ? "· Reserva" : `· Titular ${activeSlot.slice(1)}`}
          </button>
          <button onClick={() => setTab("team")} className={`flex-1 py-2.5 text-sm font-semibold ${tab === "team" ? "bg-primary/10 text-primary border-b-2 border-primary" : "text-muted-foreground hover:bg-accent"}`}>
            Escuderia
          </button>
        </div>

        {tab === "drivers" && (
          <>
            <div className="p-3 border-b border-border">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar piloto ou equipe…"
                  className="w-full rounded-md border border-input bg-background pl-8 pr-3 py-2 text-sm" />
              </div>
            </div>
            <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {filteredDrivers.map((d: any) => {
                const inSlot = picks.d1 === d.id ? "T1" : picks.d2 === d.id ? "T2" : picks.d3 === d.id ? "T3" : picks.reserve === d.id ? "R" : null;
                const { blocked, reason } = driverBlocked(d);
                return (
                  <button key={d.id} disabled={isLocked || (blocked && !inSlot)} onClick={() => pickDriver(d)}
                    className={`rounded-lg border-2 p-2.5 text-left flex items-center gap-2.5 transition relative ${
                      inSlot ? "border-primary bg-primary/10 ring-1 ring-primary/40"
                      : blocked ? "border-border/40 bg-card/40 opacity-40 cursor-not-allowed"
                      : "border-border bg-card hover:border-primary/50 hover:bg-primary/5"
                    }`}
                    style={{ borderLeftColor: d.teams?.color_hex || "#888", borderLeftWidth: 4 }}
                    title={blocked ? reason : ""}>
                    <DriverAvatar url={d.headshot_url} name={d.last_name} color={d.teams?.color_hex} size={44} />
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-sm truncate">
                        <span className="text-muted-foreground font-mono text-xs mr-1">#{d.number}</span>
                        {d.first_name} <span className="font-bold">{d.last_name}</span>
                      </div>
                      <div className="text-xs text-muted-foreground truncate">{d.teams?.short_code} • <span className="font-mono font-semibold text-foreground">{fmtMoney(d.price)}</span></div>
                      {blocked && !inSlot && reason && <div className="text-[10px] text-destructive mt-0.5">{reason}</div>}
                    </div>
                    {inSlot && <div className="rounded bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground shrink-0">{inSlot}</div>}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {tab === "team" && (
          <div className="p-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {teams?.map(t => {
              const selected = picks.team === t.id;
              const { blocked, reason } = teamBlocked(t);
              return (
                <button key={t.id} disabled={isLocked || (blocked && !selected)} onClick={() => pickTeam(t)}
                  className={`rounded-lg border-2 p-3 text-left transition ${
                    selected ? "border-primary bg-primary/10 ring-1 ring-primary/40"
                    : blocked ? "border-border/40 bg-card/40 opacity-40 cursor-not-allowed"
                    : "border-border bg-card hover:border-primary/50"
                  }`}
                  style={{ borderLeftColor: t.color_hex, borderLeftWidth: 4 }}>
                  <div className="font-semibold text-sm truncate">{t.name}</div>
                  <div className="text-xs text-muted-foreground mt-0.5 font-mono">{fmtMoney(t.price)}</div>
                  {blocked && !selected && reason && <div className="text-[10px] text-destructive mt-1">{reason}</div>}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Ação salvar fixa embaixo em mobile */}
      <div className="fixed bottom-0 inset-x-0 z-30 border-t border-border bg-background/95 backdrop-blur p-3 sm:static sm:border-0 sm:bg-transparent sm:p-0">
        <button
          onClick={save}
          disabled={!ready || saving}
          className={`w-full rounded-md py-3 font-bold text-primary-foreground shadow-lg shadow-primary/20 transition active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 ${
            justSaved ? "bg-emerald-600 hover:bg-emerald-600" : "bg-primary hover:bg-primary/90"
          }`}
        >
          {saving ? (
            <><Loader2 className="h-4 w-4 animate-spin" /> Salvando…</>
          ) : justSaved ? (
            <><Check className="h-4 w-4" /> Time salvo!</>
          ) : isLocked ? (
            "PICKS TRAVADOS"
          ) : existingPick ? (
            "ATUALIZAR TIME"
          ) : ready ? (
            "SALVAR TIME"
          ) : (
            "Complete sua escalação"
          )}
        </button>
      </div>
    </div>
  );
}

function SlotCard({ label, driver, active, onSelect, onClear, icon: Icon, accent, hint }: {
  label: string; slot: Slot; driver: any; active: boolean; onSelect: () => void; onClear: () => void; icon: any; accent?: boolean; hint?: string;
}) {
  return (
    <div className={`relative rounded-lg border-2 p-2 min-h-[80px] transition ${active ? "border-primary ring-1 ring-primary/40" : accent ? "border-primary/30" : "border-border"} bg-card`}>
      <button onClick={onSelect} className="absolute inset-0 rounded-lg" aria-label={`Selecionar ${label}`} />
      <div className="flex items-center gap-2 pointer-events-none">
        {driver ? (
          <>
            <DriverAvatar url={driver.headshot_url} name={driver.last_name} color={driver.teams?.color_hex} size={40} />
            <div className="min-w-0 flex-1">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
              <div className="font-bold text-sm truncate">{driver.last_name}</div>
              <div className="text-[11px] text-muted-foreground font-mono">{fmtMoney(driver.price)}</div>
            </div>
          </>
        ) : (
          <>
            <div className="h-10 w-10 rounded-full border-2 border-dashed border-border grid place-items-center text-muted-foreground shrink-0">
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
              <div className="text-xs italic text-muted-foreground">escolher</div>
              {hint && <div className="text-[9px] text-primary/70">{hint}</div>}
            </div>
          </>
        )}
      </div>
      {driver && (
        <button onClick={(e) => { e.stopPropagation(); onClear(); }} className="absolute top-1 right-1 rounded p-1 text-muted-foreground hover:bg-destructive/20 hover:text-destructive z-10" aria-label="Remover">
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

function TeamSlotCard({ label, team, active, onSelect, onClear }: {
  label: string; team: any; active: boolean; onSelect: () => void; onClear: () => void;
}) {
  return (
    <div className={`relative rounded-lg border-2 p-2 min-h-[80px] transition ${active ? "border-primary ring-1 ring-primary/40" : "border-border"} bg-card`}
      style={team ? { borderLeftColor: team.color_hex, borderLeftWidth: 4 } : undefined}>
      <button onClick={onSelect} className="absolute inset-0 rounded-lg" aria-label={`Selecionar ${label}`} />
      <div className="pointer-events-none">
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
        {team ? (
          <>
            <div className="font-bold text-sm truncate mt-1">{team.name}</div>
            <div className="text-[11px] text-muted-foreground font-mono">{fmtMoney(team.price)}</div>
          </>
        ) : (
          <div className="text-xs italic text-muted-foreground mt-1">escolher escuderia</div>
        )}
      </div>
      {team && (
        <button onClick={(e) => { e.stopPropagation(); onClear(); }} className="absolute top-1 right-1 rounded p-1 text-muted-foreground hover:bg-destructive/20 hover:text-destructive z-10" aria-label="Remover">
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}
