import { isGameFinalized, ourTeamOutcomeFromFinalScore } from "@/lib/gameRecord";
import type { Game } from "@/lib/types";

export type GameOutcome = "W" | "L" | "T";

/** Below this many finished games, trends and the expected record are mostly noise. */
export const SMALL_SAMPLE_GAMES = 8;

/** A game with a final score, from our side. */
export type ScoredGame = {
  game: Game;
  runsFor: number;
  runsAgainst: number;
  outcome: GameOutcome;
};

export type SeasonSummary = {
  wins: number;
  losses: number;
  ties: number;
  /** Games with a final score. */
  decided: number;
  runsForPerGame: number | null;
  runsAgainstPerGame: number | null;
  runDifferential: number;
  /**
   * Pythagorean record: the wins and losses that runs scored and allowed point to
   * (win share = RS² / (RS² + RA²)), over the games that were not ties.
   */
  expected: { wins: number; losses: number } | null;
  /** Current streak from the most recent decided game, e.g. `{ outcome: "W", length: 3 }`. */
  streak: { outcome: GameOutcome; length: number } | null;
};

function byDateThenTime(a: Game, b: Game): number {
  return a.date.localeCompare(b.date) || (a.game_time ?? "").localeCompare(b.game_time ?? "");
}

/** Games with a final score, oldest first. */
export function scoredGames(games: Game[]): ScoredGame[] {
  const out: ScoredGame[] = [];
  for (const game of [...games].sort(byDateThenTime)) {
    const outcome = ourTeamOutcomeFromFinalScore(game);
    if (!outcome) continue;
    const home = game.final_score_home as number;
    const away = game.final_score_away as number;
    out.push({
      game,
      outcome,
      runsFor: game.our_side === "home" ? home : away,
      runsAgainst: game.our_side === "home" ? away : home,
    });
  }
  return out;
}

/** Expected wins and losses over `games` from total runs scored and allowed; null when no runs. */
export function pythagoreanRecord(
  runsFor: number,
  runsAgainst: number,
  games: number
): { wins: number; losses: number } | null {
  const total = runsFor * runsFor + runsAgainst * runsAgainst;
  if (games <= 0 || total === 0) return null;
  const wins = Math.round((games * runsFor * runsFor) / total);
  return { wins, losses: games - wins };
}

export function summarizeSeason(games: Game[]): SeasonSummary {
  const scored = scoredGames(games);
  let wins = 0;
  let losses = 0;
  let ties = 0;
  let runsFor = 0;
  let runsAgainst = 0;
  for (const g of scored) {
    if (g.outcome === "W") wins++;
    else if (g.outcome === "L") losses++;
    else ties++;
    runsFor += g.runsFor;
    runsAgainst += g.runsAgainst;
  }
  const decided = scored.length;

  let streak: SeasonSummary["streak"] = null;
  if (decided > 0) {
    const last = scored[decided - 1]!.outcome;
    let length = 0;
    for (let i = decided - 1; i >= 0 && scored[i]!.outcome === last; i--) length++;
    streak = { outcome: last, length };
  }

  return {
    wins,
    losses,
    ties,
    decided,
    runsForPerGame: decided > 0 ? runsFor / decided : null,
    runsAgainstPerGame: decided > 0 ? runsAgainst / decided : null,
    runDifferential: runsFor - runsAgainst,
    expected: pythagoreanRecord(runsFor, runsAgainst, wins + losses),
    streak,
  };
}

/** Not-yet-finalized games on or after `today` (team date), soonest first. */
export function upcomingGames(games: Game[], today: string): Game[] {
  return [...games].filter((g) => g.date >= today && !isGameFinalized(g)).sort(byDateThenTime);
}

/** Most recent games with a final score, newest first. */
export function recentResults(games: Game[], limit: number): ScoredGame[] {
  return scoredGames(games).reverse().slice(0, limit);
}

/** "vs Tigers" at home, "@ Tigers" away. */
export function opponentLabel(game: Game): string {
  return game.our_side === "home" ? `vs ${game.away_team}` : `@ ${game.home_team}`;
}
