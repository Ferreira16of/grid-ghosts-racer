// OpenF1 API client — public, no auth, supports CORS.
// Docs: https://openf1.org/docs

const BASE = "https://api.openf1.org/v1";

async function get<T>(path: string, params: Record<string, string | number>): Promise<T[]> {
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
  const res = await fetch(`${BASE}/${path}?${qs}`);
  if (!res.ok) throw new Error(`OpenF1 ${path}: ${res.status}`);
  return (await res.json()) as T[];
}

export type OpenF1Meeting = {
  meeting_key: number;
  meeting_name: string;
  circuit_short_name: string;
  country_name: string;
  date_start: string;
  year: number;
};

export type OpenF1Session = {
  session_key: number;
  meeting_key: number;
  session_name: string;
  session_type: string;
  date_start: string;
  date_end: string;
  year: number;
};

export type OpenF1Driver = {
  driver_number: number;
  full_name: string;
  first_name: string;
  last_name: string;
  name_acronym: string;
  team_name: string;
  team_colour: string;
  headshot_url: string | null;
  country_code: string | null;
  session_key: number;
};

export type OpenF1SessionResult = {
  session_key: number;
  driver_number: number;
  position: number | null;
  dnf: boolean;
  dns: boolean;
  dsq: boolean;
  points: number;
  gap_to_leader: number | null;
  number_of_laps: number | null;
};

export type OpenF1StartingGrid = {
  session_key: number;
  driver_number: number;
  position: number;
};

export type OpenF1Pit = {
  session_key: number;
  driver_number: number;
  pit_duration: number;
  lap_number: number;
};

export type OpenF1Lap = {
  session_key: number;
  driver_number: number;
  lap_number: number;
  lap_duration: number | null;
};

export const openf1 = {
  meetings: (year: number) => get<OpenF1Meeting>("meetings", { year }),
  sessions: (meeting_key: number) => get<OpenF1Session>("sessions", { meeting_key }),
  drivers: (session_key: number) => get<OpenF1Driver>("drivers", { session_key }),
  results: (session_key: number) => get<OpenF1SessionResult>("session_result", { session_key }),
  grid: (session_key: number) => get<OpenF1StartingGrid>("starting_grid", { session_key }),
  pits: (session_key: number) => get<OpenF1Pit>("pit", { session_key }),
  laps: (session_key: number) => get<OpenF1Lap>("laps", { session_key }),
};

/** Fastest lap per driver from OpenF1 laps. */
export function fastestLapDriver(laps: OpenF1Lap[]): number | null {
  const best: Record<number, number> = {};
  for (const l of laps) {
    if (l.lap_duration == null) continue;
    if (!(l.driver_number in best) || l.lap_duration < best[l.driver_number]) {
      best[l.driver_number] = l.lap_duration;
    }
  }
  let winner: number | null = null;
  let winnerTime = Infinity;
  for (const [num, t] of Object.entries(best)) {
    if (t < winnerTime) { winnerTime = t; winner = Number(num); }
  }
  return winner;
}
