import type { Game, PAResult, PlateAppearance } from "@/lib/types";

let seq = 0;

/** Minimal plate appearance for unit tests; override any field. */
export function pa(result: PAResult, overrides: Partial<PlateAppearance> = {}): PlateAppearance {
  seq += 1;
  return {
    id: `pa-${seq}`,
    game_id: "g1",
    batter_id: "b1",
    pitcher_id: "p1",
    inning: 1,
    inning_half: "top",
    outs: 0,
    base_state: "000",
    result,
    rbi: 0,
    runs_scored_player_ids: [],
    unearned_runs_scored_player_ids: [],
    created_at: new Date(Date.UTC(2026, 0, 1, 0, 0, seq)).toISOString(),
    ...overrides,
  } as PlateAppearance;
}

/** Repeat a result n times. */
export function pas(result: PAResult, n: number, overrides: Partial<PlateAppearance> = {}): PlateAppearance[] {
  return Array.from({ length: n }, () => pa(result, overrides));
}

export function game(overrides: Partial<Game> = {}): Game {
  return {
    id: "g1",
    date: "2026-05-01",
    home_team: "Home",
    away_team: "Away",
    our_side: "home",
    final_score_home: null,
    final_score_away: null,
    ...overrides,
  } as Game;
}
