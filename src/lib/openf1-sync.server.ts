import type { SupabaseClient } from "@supabase/supabase-js";
import { computeDriverPoints, DEFAULT_RULES, type ScoringRules } from "./scoring";

const OPENF1 = "https://api.openf1.org/v1";
const SEASON = 2026;

type LogFn = (message: string) => void;

type SyncContext = {
  sb: SupabaseClient;
  log: string[];
};

type Meeting = {
  meeting_key: number;
  meeting_name: string;
  circuit_short_name: string;
  country_name: string;
  date_start: string;
  year: number;
};

type Session = {
  session_key: number;
  meeting_key: number;
  session_name: string;
  session_type: string;
  date_start: string;
  date_end: string;
  year: number;
};

type Driver = {
  driver_number: number;
  full_name: string;
  first_name: string;
  last_name: string;
  name_acronym: string;
  team_name: string;
  team_colour: string;
  headshot_url: string | null;
  country_code: string | null;
};

type Result = {
  session_key: number;
  driver_number: number;
  position: number | null;
  dnf: boolean;
  dns: boolean;
  dsq: boolean;
  points: number;
  number_of_laps: number | null;
};

type Grid = {
  session_key: number;
  driver_number: number;
  position: number;
};

type Lap = {
  session_key: number;
  driver_number: number;
  lap_number: number;
  lap_duration: number | null;
};

type Pit = {
  session_key: number;
  driver_number: number;
  pit_duration?: number | null;
  stop_duration?: number | null;
  lane_duration?: number | null;
  lap_number: number | null;
};

let lastOpenF1Request = 0;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function throttleOpenF1() {
  const elapsed = Date.now() - lastOpenF1Request;
  if (elapsed < 425) await sleep(425 - elapsed);
  lastOpenF1Request = Date.now();
}

function qs(params: Record<string, string | number | boolean | null | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined) query.set(key, String(value));
  }
  return query.toString();
}

async function openf1<T>(path: string, params: Record<string, string | number | boolean | null | undefined>, optional = false): Promise<T[]> {
  const url = `${OPENF1}/${path}?${qs(params)}`;
  let lastError: unknown;

  for (let attempt = 0; attempt < 4; attempt++) {
    await throttleOpenF1();
    try {
      const res = await fetch(url, {
        headers: {
          accept: "application/json",
          "user-agent": "F1 Draft League sync/1.0",
        },
      });

      if (res.status === 404 && optional) return [];
      if (res.status === 429 || res.status >= 500) {
        const retryAfter = Number(res.headers.get("retry-after") ?? "0");
        await sleep(retryAfter > 0 ? retryAfter * 1000 : 750 * (attempt + 1));
        lastError = new Error(`OpenF1 ${path}: ${res.status}`);
        continue;
      }
      if (!res.ok) {
        if (optional) return [];
        throw new Error(`OpenF1 ${path}: ${res.status}`);
      }
      return (await res.json()) as T[];
    } catch (error) {
      lastError = error;
      await sleep(650 * (attempt + 1));
    }
  }

  if (optional) return [];
  throw lastError instanceof Error ? lastError : new Error(`OpenF1 ${path}: falha de rede`);
}

function addLog(ctx: SyncContext, message: string) {
  ctx.log.push(message);
}

function mapSessionKind(name: string, type: string): string | null {
  const n = name.toLowerCase();
  const t = type?.toLowerCase?.() ?? "";
  if (n.includes("practice 1")) return "fp1";
  if (n.includes("practice 2")) return "fp2";
  if (n.includes("practice 3")) return "fp3";
  if (n.includes("sprint qualifying") || n.includes("sprint shootout")) return "sprint_quali";
  if (n === "sprint" || (t === "race" && n.includes("sprint"))) return "sprint";
  if (n === "qualifying" || n.includes("qualifying")) return "quali";
  if (n === "race" || (t === "race" && !n.includes("sprint"))) return "race";
  return null;
}

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function teamCode(teamName: string) {
  const words = normalizeText(teamName).split(" ").filter(Boolean);
  if (words.includes("red") && words.includes("bull")) return "RBR";
  if (words.includes("mercedes")) return "MER";
  if (words.includes("ferrari")) return "FER";
  if (words.includes("mclaren")) return "MCL";
  if (words.includes("aston")) return "AST";
  if (words.includes("alpine")) return "ALP";
  if (words.includes("williams")) return "WIL";
  if (words.includes("haas")) return "HAS";
  if (words.includes("sauber") || words.includes("kick")) return "SAU";
  if (words.includes("racing") && words.includes("bulls")) return "RB";
  return words.join(" ").slice(0, 3).toUpperCase() || "TBD";
}

function fastestLapDriver(laps: Lap[]) {
  const best = new Map<number, number>();
  for (const lap of laps) {
    if (lap.lap_duration == null || lap.lap_duration <= 0) continue;
    const current = best.get(lap.driver_number);
    if (current == null || lap.lap_duration < current) best.set(lap.driver_number, lap.lap_duration);
  }
  let winner: number | null = null;
  let time = Infinity;
  for (const [driver, lapTime] of best) {
    if (lapTime < time) {
      winner = driver;
      time = lapTime;
    }
  }
  return winner;
}

function normalizeRules(raw: unknown): ScoringRules {
  const config = (raw && typeof raw === "object" ? raw : DEFAULT_RULES) as ScoringRules & Record<string, any>;
  return {
    ...DEFAULT_RULES,
    ...config,
    race_positions: config.race_positions ?? config.race ?? DEFAULT_RULES.race_positions,
    pole: config.pole ?? config.quali?.pole ?? DEFAULT_RULES.pole,
    fastest_lap: config.fastest_lap ?? DEFAULT_RULES.fastest_lap,
    dnf_penalty: config.dnf_penalty ?? config.dnf ?? DEFAULT_RULES.dnf_penalty,
    overtake: config.overtake ?? DEFAULT_RULES.overtake,
  };
}

function teamPitPoints(rank: number, totalTeams: number, rules: any) {
  const pitRules = rules?.team_pitstops ?? { top10: 10, top25: 5, bottom25: -5, bottom10: -10 };
  const top10Cut = Math.max(1, Math.ceil(totalTeams * 0.1));
  const top25Cut = Math.max(1, Math.ceil(totalTeams * 0.25));
  const bottom10Start = totalTeams - top10Cut + 1;
  const bottom25Start = totalTeams - top25Cut + 1;
  if (rank <= top10Cut) return Number(pitRules.top10 ?? 10);
  if (rank <= top25Cut) return Number(pitRules.top25 ?? 5);
  if (rank >= bottom10Start) return Number(pitRules.bottom10 ?? -10);
  if (rank >= bottom25Start) return Number(pitRules.bottom25 ?? -5);
  return 0;
}

async function logJob(ctx: SyncContext, kind: string, status: "success" | "error", result: Record<string, unknown>, error?: string) {
  try {
    await ctx.sb.from("sync_jobs").insert({
      kind,
      status,
      result,
      error: error ?? null,
      finished_at: new Date().toISOString(),
    });
  } catch {
    // O sync principal nunca deve falhar só porque o histórico não aceitou escrita.
  }
}

async function upsertSessions(ctx: SyncContext, gpId: string, sessions: Session[]) {
  for (const session of sessions) {
    const kind = mapSessionKind(session.session_name, session.session_type);
    if (!kind) continue;
    const { error } = await ctx.sb.from("sessions").upsert(
      {
        gp_id: gpId,
        kind,
        starts_at: session.date_start,
        ends_at: session.date_end,
        openf1_session_key: session.session_key,
      },
      { onConflict: "gp_id,kind" },
    );
    if (error) throw error;
  }
}

async function recomputeDriverTotals(ctx: SyncContext, season = SEASON) {
  const { data: gps } = await ctx.sb.from("gps").select("id").eq("season_id", season);
  const gpIds = (gps ?? []).map((g: any) => g.id);
  if (!gpIds.length) return;

  const { data: sessions } = await ctx.sb.from("sessions").select("id").in("gp_id", gpIds).eq("kind", "race");
  const sessionIds = (sessions ?? []).map((s: any) => s.id);

  const totals = new Map<string, number>();
  if (sessionIds.length) {
    const { data: rows, error } = await ctx.sb.from("race_results").select("driver_id, points_awarded").in("session_id", sessionIds);
    if (error) throw error;
    for (const row of rows ?? []) totals.set(row.driver_id, (totals.get(row.driver_id) ?? 0) + Number(row.points_awarded ?? 0));
  }

  const { data: drivers } = await ctx.sb.from("drivers").select("id").eq("season_id", season);
  for (const driver of drivers ?? []) {
    await ctx.sb.from("drivers").update({ total_points: Math.round(totals.get(driver.id) ?? 0) }).eq("id", driver.id);
  }
}

async function recomputePickTotals(ctx: SyncContext, season = SEASON) {
  const { data: gps } = await ctx.sb.from("gps").select("id").eq("season_id", season);
  const gpIds = (gps ?? []).map((g: any) => g.id);
  if (!gpIds.length) return;

  const { data: picks, error } = await ctx.sb.from("gp_picks").select("user_id, league_id, total_points").in("gp_id", gpIds);
  if (error) throw error;

  const profileTotals = new Map<string, number>();
  const memberTotals = new Map<string, { userId: string; leagueId: string; total: number }>();
  for (const pick of picks ?? []) {
    const total = Number(pick.total_points ?? 0);
    profileTotals.set(pick.user_id, (profileTotals.get(pick.user_id) ?? 0) + total);
    const key = `${pick.league_id}:${pick.user_id}`;
    const current = memberTotals.get(key) ?? { userId: pick.user_id, leagueId: pick.league_id, total: 0 };
    current.total += total;
    memberTotals.set(key, current);
  }

  const { data: profiles } = await ctx.sb.from("profiles").select("id");
  for (const profile of profiles ?? []) {
    await ctx.sb.from("profiles").update({ total_points: Math.round(profileTotals.get(profile.id) ?? 0) }).eq("id", profile.id);
  }
  for (const row of memberTotals.values()) {
    await ctx.sb.from("league_members").update({ total_points: Math.round(row.total) }).eq("league_id", row.leagueId).eq("user_id", row.userId);
  }
}

async function fallbackDriverPrices(ctx: SyncContext, gpId: string, driverPoints: Map<string, number>) {
  if (!driverPoints.size) return;
  const avg = [...driverPoints.values()].reduce((sum, pts) => sum + pts, 0) / driverPoints.size;
  const { data: drivers } = await ctx.sb.from("drivers").select("id, price").in("id", [...driverPoints.keys()]);
  for (const driver of drivers ?? []) {
    const pts = driverPoints.get(driver.id) ?? 0;
    const price = Math.max(4_000_000, Math.min(35_000_000, Math.round(Number(driver.price ?? 0) * (1 + (pts - avg) / 500))));
    await ctx.sb.from("drivers").update({ price }).eq("id", driver.id);
    await ctx.sb.from("pricing_history").insert({ gp_id: gpId, driver_id: driver.id, price });
  }
}

async function updateTeamPrices(ctx: SyncContext, gpId: string, teamPoints: Map<string, number>) {
  if (!teamPoints.size) return;
  const avg = [...teamPoints.values()].reduce((sum, pts) => sum + pts, 0) / teamPoints.size;
  const { data: teams } = await ctx.sb.from("teams").select("id, price").in("id", [...teamPoints.keys()]);
  for (const team of teams ?? []) {
    const pts = teamPoints.get(team.id) ?? 0;
    const price = Math.max(2_500_000, Math.min(25_000_000, Math.round(Number(team.price ?? 0) * (1 + (pts - avg) / 500))));
    await ctx.sb.from("teams").update({ price }).eq("id", team.id);
    await ctx.sb.from("pricing_history").insert({ gp_id: gpId, team_id: team.id, price });
  }
}

async function supportsTable(ctx: SyncContext, table: string) {
  const { error } = await ctx.sb.from(table).select("id", { head: true, count: "exact" }).limit(1);
  return !error;
}

async function upsertTeamResultsIfAvailable(ctx: SyncContext, gpId: string, teamPoints: Map<string, number>, teamBestMs: Map<string, number>) {
  if (!(await supportsTable(ctx, "team_results"))) {
    addLog(ctx, "team_results ainda não existe; rode MIGRATION_V4.sql para histórico de equipes.");
    return;
  }
  for (const [teamId, points] of teamPoints) {
    await ctx.sb.from("team_results").upsert(
      {
        gp_id: gpId,
        team_id: teamId,
        pit_rank_points: points,
        best_pit_ms: teamBestMs.get(teamId) ?? null,
      },
      { onConflict: "gp_id,team_id" },
    );
  }
}

async function recomputeTeamTotalsIfAvailable(ctx: SyncContext, season = SEASON) {
  if (!(await supportsTable(ctx, "team_results"))) return;
  const { data: gps } = await ctx.sb.from("gps").select("id").eq("season_id", season);
  const gpIds = (gps ?? []).map((g: any) => g.id);
  const totals = new Map<string, number>();
  if (gpIds.length) {
    const { data: rows } = await ctx.sb.from("team_results").select("team_id, pit_rank_points").in("gp_id", gpIds);
    for (const row of rows ?? []) totals.set(row.team_id, (totals.get(row.team_id) ?? 0) + Number(row.pit_rank_points ?? 0));
  }
  const { data: teams } = await ctx.sb.from("teams").select("id").eq("season_id", season);
  for (const team of teams ?? []) {
    await ctx.sb.from("teams").update({ total_points: Math.round(totals.get(team.id) ?? 0) }).eq("id", team.id);
  }
}

export async function verifyAdminFromJwt(jwt: string) {
  if (!jwt) return false;
  const { sbAsUser } = await import("./sb.server");
  const sb = sbAsUser(jwt);
  const rpc = await sb.rpc("is_admin");
  if (!rpc.error) return !!rpc.data;
  const { data } = await sb.from("user_roles").select("role").eq("role", "admin").maybeSingle();
  return !!data;
}

export async function createSyncContext() {
  const { sbAdmin } = await import("./sb.server");
  return { sb: sbAdmin(), log: [] } satisfies SyncContext;
}

export async function syncCalendar(ctx: SyncContext, year = SEASON) {
  addLog(ctx, `Buscando calendário OpenF1 ${year}…`);
  const meetings = await openf1<Meeting>("meetings", { year });
  const sorted = [...meetings].sort((a, b) => new Date(a.date_start).getTime() - new Date(b.date_start).getTime());
  addLog(ctx, `${sorted.length} GPs encontrados.`);

  for (let index = 0; index < sorted.length; index++) {
    const meeting = sorted[index];
    const round = index + 1;
    addLog(ctx, `R${round} ${meeting.meeting_name}: sessions…`);
    const sessions = await openf1<Session>("sessions", { meeting_key: meeting.meeting_key }, true);
    const race = sessions.find((s) => mapSessionKind(s.session_name, s.session_type) === "race");
    const quali = sessions.find((s) => mapSessionKind(s.session_name, s.session_type) === "quali");
    const sprintQuali = sessions.find((s) => mapSessionKind(s.session_name, s.session_type) === "sprint_quali");

    const { data: gp, error } = await ctx.sb.from("gps").upsert(
      {
        season_id: year,
        round,
        name: meeting.meeting_name,
        short_name: meeting.circuit_short_name || meeting.meeting_name,
        circuit_name: meeting.circuit_short_name,
        country: meeting.country_name,
        starts_at: meeting.date_start,
        race_at: race?.date_start ?? meeting.date_start,
        picks_lock_at: (sprintQuali ?? quali ?? race)?.date_start ?? meeting.date_start,
        openf1_meeting_key: meeting.meeting_key,
      },
      { onConflict: "season_id,round" },
    ).select("id").maybeSingle();
    if (error) throw error;
    if (gp?.id) await upsertSessions(ctx, gp.id, sessions);
  }

  await logJob(ctx, "sync_calendar", "success", { count: sorted.length, log: ctx.log });
  return { count: sorted.length };
}

export async function syncDrivers(ctx: SyncContext, year = SEASON) {
  addLog(ctx, "Buscando roster OpenF1…");
  const meetings = await openf1<Meeting>("meetings", { year });
  const sorted = [...meetings].sort((a, b) => new Date(b.date_start).getTime() - new Date(a.date_start).getTime());
  let drivers: Driver[] = [];
  let sessionKey: number | null = null;

  for (const meeting of sorted) {
    const sessions = await openf1<Session>("sessions", { meeting_key: meeting.meeting_key }, true);
    for (const session of [...sessions].sort((a, b) => new Date(b.date_start).getTime() - new Date(a.date_start).getTime())) {
      const rows = await openf1<Driver>("drivers", { session_key: session.session_key }, true);
      if (rows.length) {
        drivers = rows;
        sessionKey = session.session_key;
        break;
      }
    }
    if (drivers.length) break;
  }

  if (!drivers.length) throw new Error("OpenF1 ainda não retornou roster para 2026.");

  const teamByName = new Map<string, string>();
  for (const driver of drivers) {
    const code = teamCode(driver.team_name);
    const color = driver.team_colour?.startsWith("#") ? driver.team_colour : `#${driver.team_colour || "888888"}`;
    const { data: team, error } = await ctx.sb.from("teams").upsert(
      { season_id: year, name: driver.team_name, short_code: code, color_hex: color },
      { onConflict: "season_id,short_code" },
    ).select("id").maybeSingle();
    if (error) throw error;
    if (team?.id) teamByName.set(driver.team_name, team.id);
  }

  let updated = 0;
  for (const driver of drivers) {
    const teamId = teamByName.get(driver.team_name) ?? null;
    const payload = {
      season_id: year,
      team_id: teamId,
      number: driver.driver_number,
      first_name: driver.first_name || driver.full_name.split(" ")[0] || "Piloto",
      last_name: driver.last_name || driver.full_name.split(" ").slice(1).join(" ") || String(driver.driver_number),
      short_code: driver.name_acronym || String(driver.driver_number),
      country: driver.country_code,
      headshot_url: driver.headshot_url,
      openf1_driver_number: driver.driver_number,
    };
    const { error } = await ctx.sb.from("drivers").upsert(payload, { onConflict: "season_id,number" });
    if (error) throw error;
    updated++;
  }

  addLog(ctx, `${updated} pilotos sincronizados pelo session_key ${sessionKey}.`);
  await logJob(ctx, "sync_drivers", "success", { updated, sessionKey, log: ctx.log });
  return { updated, sessionKey };
}

async function ensureGpMeetingKey(ctx: SyncContext, gp: any) {
  if (gp.openf1_meeting_key) return gp.openf1_meeting_key as number;
  const meetings = await openf1<Meeting>("meetings", { year: gp.season_id ?? SEASON });
  const sorted = [...meetings].sort((a, b) => new Date(a.date_start).getTime() - new Date(b.date_start).getTime());
  const byRound = sorted[(gp.round ?? 1) - 1];
  const byName = sorted.find((m) => normalizeText(m.meeting_name).includes(normalizeText(gp.name).replace(/ grand prix$/, "")));
  const meeting = byName ?? byRound;
  if (!meeting) throw new Error("GP sem meeting_key e não encontrado na OpenF1. Rode Sync calendário.");
  await ctx.sb.from("gps").update({ openf1_meeting_key: meeting.meeting_key }).eq("id", gp.id);
  return meeting.meeting_key;
}

export async function syncGpResults(ctx: SyncContext, gpId: string) {
  const { data: gp, error: gpError } = await ctx.sb.from("gps").select("*").eq("id", gpId).maybeSingle();
  if (gpError) throw gpError;
  if (!gp) throw new Error("GP não encontrado.");

  const meetingKey = await ensureGpMeetingKey(ctx, gp);
  addLog(ctx, `Buscando sessions do ${gp.name}…`);
  const sessions = await openf1<Session>("sessions", { meeting_key: meetingKey });
  await upsertSessions(ctx, gp.id, sessions);

  const race = sessions.find((s) => mapSessionKind(s.session_name, s.session_type) === "race");
  if (!race) throw new Error("OpenF1 não retornou sessão Race para este GP.");
  addLog(ctx, `Race session ${race.session_key}. Puxando resultados, grid, voltas e pitstops…`);

  const results = await openf1<Result>("session_result", { session_key: race.session_key });
  if (!results.length) throw new Error("Sem resultados da OpenF1 para essa corrida ainda.");
  const grid = await openf1<Grid>("starting_grid", { session_key: race.session_key }, true);
  if (!grid.length) addLog(ctx, "starting_grid indisponível; usando qualifying como fallback de pole e sem overtakes exatos.");
  const laps = await openf1<Lap>("laps", { session_key: race.session_key }, true);
  if (!laps.length) addLog(ctx, "laps indisponível; fastest lap não será pontuada neste sync.");
  const pits = await openf1<Pit>("pit", { session_key: race.session_key }, true);
  if (!pits.length) addLog(ctx, "pitstops indisponíveis; equipes ficam com 0 ponto neste GP.");

  let poleDriver = grid.find((row) => row.position === 1)?.driver_number ?? null;
  if (poleDriver == null) {
    const quali = sessions.find((s) => mapSessionKind(s.session_name, s.session_type) === "quali");
    if (quali) {
      const qres = await openf1<Result>("session_result", { session_key: quali.session_key }, true);
      poleDriver = qres.find((row) => row.position === 1)?.driver_number ?? null;
    }
  }
  const flDriver = fastestLapDriver(laps);
  addLog(ctx, `Pole: #${poleDriver ?? "?"}; FL: #${flDriver ?? "?"}.`);

  const { data: rulesRow } = await ctx.sb.from("scoring_config").select("config").eq("id", 1).maybeSingle();
  const rules = normalizeRules(rulesRow?.config);
  const rawRules = rulesRow?.config ?? DEFAULT_RULES;

  const { data: raceRow, error: raceRowError } = await ctx.sb.from("sessions").select("id").eq("gp_id", gp.id).eq("kind", "race").maybeSingle();
  if (raceRowError) throw raceRowError;
  if (!raceRow?.id) throw new Error("Não foi possível criar/encontrar a sessão Race no banco.");

  const { data: allDrivers, error: driversError } = await ctx.sb
    .from("drivers")
    .select("id, team_id, openf1_driver_number, number")
    .eq("season_id", gp.season_id ?? SEASON);
  if (driversError) throw driversError;
  const byNumber = new Map<number, any>();
  for (const driver of allDrivers ?? []) {
    if (driver.openf1_driver_number != null) byNumber.set(Number(driver.openf1_driver_number), driver);
    byNumber.set(Number(driver.number), driver);
  }

  const driverPoints = new Map<string, number>();
  const gridByDriver = new Map(grid.map((row) => [row.driver_number, row.position]));
  for (const result of results) {
    const driver = byNumber.get(result.driver_number);
    if (!driver?.id) {
      addLog(ctx, `Piloto #${result.driver_number} não existe no roster local; ignorado.`);
      continue;
    }
    const gridPosition = gridByDriver.get(result.driver_number) ?? null;
    const overtakes = gridPosition && result.position ? Math.max(0, gridPosition - result.position) : 0;
    const points = computeDriverPoints({
      position: result.position,
      isDnf: !!result.dnf,
      isPole: result.driver_number === poleDriver,
      isFastestLap: result.driver_number === flDriver,
      overtakes,
      rules,
    });
    driverPoints.set(driver.id, points);
    const { error } = await ctx.sb.from("race_results").upsert(
      {
        session_id: raceRow.id,
        driver_id: driver.id,
        position: result.position,
        grid_position: gridPosition,
        overtakes,
        laps_completed: result.number_of_laps ?? 0,
        status: result.dnf ? "DNF" : result.dsq ? "DSQ" : result.dns ? "DNS" : "Finished",
        is_dnf: !!result.dnf,
        is_fastest_lap: result.driver_number === flDriver,
        is_pole: result.driver_number === poleDriver,
        points_awarded: points,
        metadata: { openf1_points: result.points },
      },
      { onConflict: "session_id,driver_id" },
    );
    if (error) throw error;
  }

  const teamBestMs = new Map<string, number>();
  if (pits.length) {
    await ctx.sb.from("pitstops").delete().eq("session_id", raceRow.id);
    const pitRows = [];
    for (const pit of pits) {
      const driver = byNumber.get(pit.driver_number);
      if (!driver?.id || !driver.team_id) continue;
      const seconds = pit.pit_duration ?? pit.stop_duration ?? pit.lane_duration;
      if (seconds == null || seconds <= 0) continue;
      const durationMs = Math.round(seconds * 1000);
      const best = teamBestMs.get(driver.team_id);
      if (best == null || durationMs < best) teamBestMs.set(driver.team_id, durationMs);
      pitRows.push({
        session_id: raceRow.id,
        team_id: driver.team_id,
        driver_id: driver.id,
        duration_ms: durationMs,
        lap_number: pit.lap_number ?? null,
      });
    }
    for (let i = 0; i < pitRows.length; i += 100) {
      const chunk = pitRows.slice(i, i + 100);
      if (chunk.length) await ctx.sb.from("pitstops").insert(chunk);
    }
  }

  const rankedTeams = [...teamBestMs.entries()].sort((a, b) => a[1] - b[1]);
  const teamPoints = new Map<string, number>();
  rankedTeams.forEach(([teamId], index) => teamPoints.set(teamId, teamPitPoints(index + 1, rankedTeams.length, rawRules)));
  await upsertTeamResultsIfAvailable(ctx, gp.id, teamPoints, teamBestMs);

  const { data: picks, error: picksError } = await ctx.sb
    .from("gp_picks")
    .select("id, driver1_id, driver2_id, driver3_id, reserve_driver_id, team_id")
    .eq("gp_id", gp.id);
  if (picksError) throw picksError;
  for (const pick of picks ?? []) {
    const total =
      (driverPoints.get(pick.driver1_id) ?? 0) +
      (driverPoints.get(pick.driver2_id) ?? 0) +
      (driverPoints.get(pick.driver3_id) ?? 0) +
      (driverPoints.get(pick.reserve_driver_id) ?? 0) * 0.5 +
      (teamPoints.get(pick.team_id) ?? 0);
    await ctx.sb.from("gp_picks").update({ total_points: Math.round(total), locked: true }).eq("id", pick.id);
  }

  await recomputeDriverTotals(ctx, gp.season_id ?? SEASON);
  await recomputeTeamTotalsIfAvailable(ctx, gp.season_id ?? SEASON);
  await recomputePickTotals(ctx, gp.season_id ?? SEASON);

  addLog(ctx, "Recalculando valores dinâmicos…");
  const priceRpc = await ctx.sb.rpc("recompute_driver_prices", { _gp_id: gp.id });
  if (priceRpc.error) {
    addLog(ctx, `RPC de preço falhou (${priceRpc.error.message}); usando fallback JS.`);
    await fallbackDriverPrices(ctx, gp.id, driverPoints);
  }
  await updateTeamPrices(ctx, gp.id, teamPoints);

  addLog(ctx, `${gp.name}: ${driverPoints.size} pilotos, ${teamPoints.size} equipes e ${picks?.length ?? 0} escalações atualizadas.`);
  await logJob(ctx, "sync_results", "success", {
    gp: gp.name,
    gpId: gp.id,
    drivers: driverPoints.size,
    teams: teamPoints.size,
    picks: picks?.length ?? 0,
    log: ctx.log,
  });

  return { gp: gp.name, drivers: driverPoints.size, teams: teamPoints.size, picks: picks?.length ?? 0 };
}

export async function closeMarket(ctx: SyncContext) {
  const { error } = await ctx.sb.rpc("auto_close_market");
  if (error) throw error;
  addLog(ctx, "Mercado fechado para GPs com lock vencido.");
  await logJob(ctx, "close_market", "success", { log: ctx.log });
  return { ok: true };
}

export async function runCronSync(ctx: SyncContext) {
  await closeMarket(ctx);
  const nowIso = new Date().toISOString();
  const { data: gps, error } = await ctx.sb
    .from("gps")
    .select("id, round, name")
    .eq("season_id", SEASON)
    .lt("race_at", nowIso)
    .order("round");
  if (error) throw error;

  const synced: string[] = [];
  for (const gp of gps ?? []) {
    const { data: raceRow } = await ctx.sb.from("sessions").select("id").eq("gp_id", gp.id).eq("kind", "race").maybeSingle();
    if (raceRow?.id) {
      const { count } = await ctx.sb.from("race_results").select("id", { count: "exact", head: true }).eq("session_id", raceRow.id);
      if ((count ?? 0) > 0) continue;
    }
    try {
      await syncGpResults(ctx, gp.id);
      synced.push(gp.name);
    } catch (error) {
      addLog(ctx, `R${gp.round} ${gp.name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  await logJob(ctx, "cron_sync", "success", { synced, log: ctx.log });
  return { synced };
}