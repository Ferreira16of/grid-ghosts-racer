// Point calculation based on scoring_rules config.
// Default F1 points table: 1st=25 ... 10th=1
export const DEFAULT_POINTS: Record<number, number> = {
  1: 25, 2: 18, 3: 15, 4: 12, 5: 10, 6: 8, 7: 6, 8: 4, 9: 2, 10: 1,
};

export type ScoringRules = {
  race_positions?: Record<string, number>;
  race?: Record<string, number>;
  pole?: number;
  fastest_lap?: number;
  dnf_penalty?: number;
  dnf?: number;
  overtake?: number;
  quali_positions?: Record<string, number>;
  quali?: Record<string, number>;
  sprint_positions?: Record<string, number>;
  team_pitstops?: Record<string, number>;
};

export const DEFAULT_RULES: ScoringRules = {
  race_positions: Object.fromEntries(Object.entries(DEFAULT_POINTS).map(([k, v]) => [k, v])),
  pole: 3,
  fastest_lap: 5,
  dnf_penalty: -5,
  overtake: 1,
  quali_positions: { "1": 5, "2": 3, "3": 1 },
  sprint_positions: { "1": 8, "2": 7, "3": 6, "4": 5, "5": 4, "6": 3, "7": 2, "8": 1 },
};

export function computeDriverPoints(input: {
  position: number | null;
  isDnf: boolean;
  isPole: boolean;
  isFastestLap: boolean;
  overtakes?: number;
  rules?: ScoringRules;
}): number {
  const raw = { ...DEFAULT_RULES, ...(input.rules ?? {}) } as ScoringRules;
  const r = {
    ...raw,
    race_positions: raw.race_positions ?? raw.race ?? DEFAULT_RULES.race_positions,
    pole: raw.pole ?? raw.quali?.pole ?? DEFAULT_RULES.pole,
    fastest_lap: raw.fastest_lap ?? DEFAULT_RULES.fastest_lap,
    dnf_penalty: raw.dnf_penalty ?? raw.dnf ?? DEFAULT_RULES.dnf_penalty,
    overtake: raw.overtake ?? DEFAULT_RULES.overtake,
  };
  let pts = 0;
  if (input.position && r.race_positions?.[String(input.position)]) pts += r.race_positions[String(input.position)];
  if (input.isPole) pts += r.pole ?? 0;
  if (input.isFastestLap) pts += r.fastest_lap ?? 0;
  if (input.isDnf) pts += r.dnf_penalty ?? 0;
  if (input.overtakes) pts += (r.overtake ?? 0) * input.overtakes;
  return pts;
}
