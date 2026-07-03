import { createFileRoute, useParams } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { sb } from "@/lib/sb";
import { useAuth, useMyProfile } from "@/lib/auth";
import { fmtMoney, fmtDateTime } from "@/lib/format";
import { toast } from "sonner";
import { DriverAvatar } from "@/components/DriverAvatar";
import { X, User2, Shield } from "lucide-react";

export const Route = createFileRoute("/_authenticated/gp/$round")({
  head: () => ({ meta: [{ title: "GP — Montar time" }] }),
  component: GpPage,
});

type Slot = "d1" | "d2" | "d3" | "reserve";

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
  // Default to Liga Oficial if present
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
  useEffect(() => {
    if (existingPick) setPicks({ d1: existingPick.driver1_id, d2: existingPick.driver2_id, d3: existingPick.driver3_id, reserve: existingPick.reserve_driver_id, team: existingPick.team_id });
  }, [existingPick]);

  const driverById = useMemo(() => new Map((drivers ?? []).map(d => [d.id, d])), [drivers]);
  const selDrivers = [picks.d1, picks.d2, picks.d3].map(id => id ? driverById.get(id) : null);
  const titulares = selDrivers.filter(Boolean) as any[];
  const selReserve = picks.reserve ? driverById.get(picks.reserve) : null;
  const selTeam = teams?.find(t => t.id === picks.team);

  const cheapestTitular = titulares.length ? Math.min(...titulares.map(d => d.price)) : Infinity;
  const budgetInitial = profile?.budget_initial ?? 100000000;
  const budgetUsed = titulares.reduce((s, d) => s + d.price, 0) + (selReserve?.price ?? 0) + (selTeam?.price ?? 0);
  const overBudget = budgetUsed > budgetInitial;
  const reserveInvalid = !!(selReserve && titulares.length && selReserve.price >= cheapestTitular);

  const isLocked = !!existingPick?.locked || !!(gp?.picks_lock_at && new Date(gp.picks_lock_at).getTime() < Date.now());
  const complete = !!(picks.d1 && picks.d2 && picks.d3 && picks.reserve && picks.team);
  const ready = complete && !overBudget && !reserveInvalid && leagueId && !isLocked;

  function clearSlot(slot: Slot) {
    if (isLocked) return;
    setPicks(p => ({ ...p, [slot]: undefined }));
    setActiveSlot(slot);
  }

  function pickDriver(d: any) {
    if (isLocked) return;
    // Deselect if same driver clicked
    const currentSlot = (["d1", "d2", "d3", "reserve"] as Slot[]).find(s => (picks as any)[s] === d.id);
    if (currentSlot) return clearSlot(currentSlot);

    // Prevent duplicates in general
    if ([picks.d1, picks.d2, picks.d3, picks.reserve].includes(d.id)) return;

    // Validate BEFORE assignment (block + toast)
    if (activeSlot === "reserve") {
      const titularPrices = [picks.d1, picks.d2, picks.d3]
        .map(id => id ? driverById.get(id)?.price ?? Infinity : Infinity)
        .filter(p => Number.isFinite(p));
      const minTit = titularPrices.length ? Math.min(...titularPrices) : Infinity;
      if (d.price >= minTit) {
        toast.error(`${d.last_name} não pode ser reserva: precisa ser mais barato que o titular mais barato (${fmtMoney(minTit)}).`);
        return;
      }
    } else {
      // If picking as titular and there's already a reserve cheaper-than-rule violation
      if (selReserve && d.price <= selReserve.price) {
        toast.error(`Titular precisa ser mais caro que a reserva (${selReserve.last_name} — ${fmtMoney(selReserve.price)}).`);
        return;
      }
    }

    setPicks(p => {
      const next = { ...p, [activeSlot]: d.id };
      // Advance activeSlot to the next empty
      const order: Slot[] = ["d1", "d2", "d3", "reserve"];
      const nextEmpty = order.find(s => !(next as any)[s]);
      if (nextEmpty) setActiveSlot(nextEmpty);
      return next;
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

  const statusLabel = isLocked ? "TRAVADO"
    : overBudget ? "Acima do orçamento"
    : reserveInvalid ? "Reserva inválida"
    : !complete ? "Incompleto"
    : "Pronto";

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-primary/30 bg-gradient-to-br from-primary/10 to-transparent p-4 sm:p-5">
        <div className="text-xs uppercase tracking-wider text-primary font-semibold">Round {gp.round}</div>
        <h1 className="font-display text-xl sm:text-2xl font-bold mt-1">{gp.name}</h1>
        <p className="text-xs sm:text-sm text-muted-foreground">{gp.circuit_name} • Picks travam em {fmtDateTime(gp.picks_lock_at)}</p>
        {isLocked && <div className="mt-2 inline-flex rounded bg-destructive/20 px-2 py-0.5 text-xs font-semibold text-destructive">PICKS TRAVADOS</div>}
      </div>

      <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
        <label className="text-xs uppercase tracking-wider text-muted-foreground">Liga</label>
        <select value={leagueId} onChange={e => setLeagueId(e.target.value)} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
          {myLeagues?.map((l: any) => (
            <option key={l.league_id} value={l.league_id}>
              {l.leagues.name}{l.leagues.slug === "oficial" ? " ⭐" : ""}
            </option>
          ))}
        </select>
      </div>

      {/* Slots visuais */}
      <section className="rounded-xl border border-border bg-card p-3 sm:p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-base sm:text-lg font-bold">Sua escalação</h2>
          <span className={`text-xs font-bold uppercase px-2 py-0.5 rounded ${ready ? "bg-primary/20 text-primary" : "bg-destructive/20 text-destructive"}`}>{statusLabel}</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <SlotCard label="Titular 1" slot="d1" active={activeSlot === "d1"} driver={selDrivers[0]} onSelect={() => setActiveSlot("d1")} onClear={() => clearSlot("d1")} icon={User2} />
          <SlotCard label="Titular 2" slot="d2" active={activeSlot === "d2"} driver={selDrivers[1]} onSelect={() => setActiveSlot("d2")} onClear={() => clearSlot("d2")} icon={User2} />
          <SlotCard label="Titular 3" slot="d3" active={activeSlot === "d3"} driver={selDrivers[2]} onSelect={() => setActiveSlot("d3")} onClear={() => clearSlot("d3")} icon={User2} />
          <SlotCard label="Reserva" slot="reserve" active={activeSlot === "reserve"} driver={selReserve} onSelect={() => setActiveSlot("reserve")} onClear={() => clearSlot("reserve")} icon={Shield} accent />
        </div>
      </section>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        <Mini label="Budget usado" value={fmtMoney(budgetUsed)} bad={overBudget} />
        <Mini label="Restante" value={fmtMoney(budgetInitial - budgetUsed)} bad={overBudget} />
        <Mini label="Reserva" value={reserveInvalid ? "Inválida" : selReserve ? "OK" : "—"} bad={reserveInvalid} />
        <Mini label="Status" value={ready ? "Pronto" : "Incompleto"} bad={!ready && !isLocked} />
      </div>

      <button onClick={save} disabled={!ready} className="w-full rounded-md bg-primary py-3 font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed">
        {existingPick ? "ATUALIZAR TIME" : "SALVAR TIME"}
      </button>

      <section>
        <h2 className="font-display text-lg font-bold mb-2">Escuderia</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
          {teams?.map(t => (
            <button key={t.id} disabled={isLocked} onClick={() => setPicks(p => ({ ...p, team: p.team === t.id ? undefined : t.id }))}
              className={`rounded-lg border-2 p-2 sm:p-3 text-left transition ${picks.team === t.id ? "border-primary bg-primary/10" : "border-border bg-card hover:border-border/60"}`}
              style={{ borderLeftColor: t.color_hex, borderLeftWidth: 4 }}>
              <div className="font-semibold text-xs sm:text-sm truncate">{t.name}</div>
              <div className="text-xs text-muted-foreground">{fmtMoney(t.price)}</div>
            </button>
          ))}
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
          <h2 className="font-display text-lg font-bold">Pilotos</h2>
          <p className="text-xs text-muted-foreground">
            Selecionando: <span className="font-bold text-primary">{activeSlot === "reserve" ? "Reserva" : `Titular ${activeSlot.slice(1)}`}</span>
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {drivers?.map((d: any) => {
            const inSlot = picks.d1 === d.id ? "1" : picks.d2 === d.id ? "2" : picks.d3 === d.id ? "3" : picks.reserve === d.id ? "R" : null;
            // Preview validation for current activeSlot
            let invalid = false; let invalidReason = "";
            if (!inSlot) {
              if (activeSlot === "reserve" && titulares.length) {
                if (d.price >= cheapestTitular) { invalid = true; invalidReason = `Mais caro que titular (${fmtMoney(cheapestTitular)})`; }
              } else if (activeSlot !== "reserve" && selReserve && d.price <= selReserve.price) {
                invalid = true; invalidReason = `Mais barato que reserva (${fmtMoney(selReserve.price)})`;
              }
            }
            return (
              <button key={d.id} disabled={isLocked} onClick={() => pickDriver(d)}
                className={`rounded-lg border-2 p-2 sm:p-3 text-left flex items-center gap-2 sm:gap-3 transition relative ${
                  inSlot ? "border-primary bg-primary/10"
                  : invalid ? "border-destructive/30 bg-destructive/5 opacity-70"
                  : "border-border bg-card hover:border-border/60"
                }`}
                style={{ borderLeftColor: d.teams?.color_hex || "#888", borderLeftWidth: 4 }}
                title={invalid ? invalidReason : ""}>
                <DriverAvatar url={d.headshot_url} name={d.last_name} color={d.teams?.color_hex} size={40} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-xs sm:text-sm truncate">#{d.number} {d.first_name} <span className="font-bold">{d.last_name}</span></div>
                  <div className="text-xs text-muted-foreground truncate">{d.teams?.short_code} • {fmtMoney(d.price)}</div>
                  {invalid && <div className="text-[10px] text-destructive mt-0.5">{invalidReason}</div>}
                </div>
                {inSlot && <div className="rounded bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground shrink-0">{inSlot}</div>}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function SlotCard({ label, driver, active, onSelect, onClear, icon: Icon, accent }: {
  label: string; slot: Slot; driver: any; active: boolean; onSelect: () => void; onClear: () => void; icon: any; accent?: boolean;
}) {
  return (
    <div className={`relative rounded-lg border-2 p-2 min-h-[76px] transition ${active ? "border-primary" : accent ? "border-primary/30" : "border-border"} bg-card`}>
      <button onClick={onSelect} className="absolute inset-0 rounded-lg" aria-label={`Selecionar ${label}`} />
      <div className="flex items-center gap-2 pointer-events-none">
        {driver ? (
          <>
            <DriverAvatar url={driver.headshot_url} name={driver.last_name} color={driver.teams?.color_hex} size={40} />
            <div className="min-w-0 flex-1">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
              <div className="font-bold text-sm truncate">{driver.last_name}</div>
              <div className="text-xs text-muted-foreground">{fmtMoney(driver.price)}</div>
            </div>
          </>
        ) : (
          <>
            <div className="h-10 w-10 rounded-full border-2 border-dashed border-border grid place-items-center text-muted-foreground shrink-0">
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
              <div className="text-xs italic text-muted-foreground">clique pra escolher</div>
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

function Mini({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
  return (
    <div className={`rounded-lg border p-2 sm:p-3 ${bad ? "border-destructive bg-destructive/10" : "border-border bg-card"}`}>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="font-display font-bold mt-0.5 text-sm sm:text-base">{value}</div>
    </div>
  );
}
