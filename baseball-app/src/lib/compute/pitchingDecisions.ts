/**
 * Suggest winning / losing / save pitchers from a game's play log (MLB rule 9.17–9.19, simplified).
 *
 * - Win: the winning team's pitcher of record when it took the lead for good. A starter needs
 *   5 innings in 9-inning ball (4 in shorter regulation games, as in NFHS / NCAA 7-inning rules);
 *   otherwise the reliever with the most outs.
 * - Loss: the pitcher charged with the go-ahead run that the winner never gave back.
 * - Save: the winner's last pitcher, if he is not the winning pitcher and either entered with a
 *   lead of 3 runs or fewer or got at least 9 outs. (The "tying run on deck" case is not detected.)
 *
 * These are suggestions for the Finalize dialog; the user confirms or changes them.
 */

import { runsOnPaForLinescore } from "@/lib/compute/boxScore";
import { outsRecordedAgainstPitcher, pitcherChargedForScoredRun } from "@/lib/compute/pitchingStats";
import { sortPasChronological } from "@/lib/compute/plateAppearanceOrder";
import { REGULATION_INNINGS } from "@/lib/leagueConfig";
import type { Game, PlateAppearance } from "@/lib/types";

type Side = "home" | "away";

export type SuggestedPitchingDecisions = {
  winningPitcherId: string | null;
  losingPitcherId: string | null;
  savePitcherId: string | null;
};

const NONE: SuggestedPitchingDecisions = { winningPitcherId: null, losingPitcherId: null, savePitcherId: null };

function otherSide(side: Side): Side {
  return side === "home" ? "away" : "home";
}

/** Outs a starter needs to qualify for the win. */
function starterMinimumOuts(regulationInnings: number): number {
  return (regulationInnings >= 9 ? 5 : 4) * 3;
}

export function suggestPitchingDecisions(
  game: Pick<Game, "id" | "starting_pitcher_home_id" | "starting_pitcher_away_id">,
  pas: PlateAppearance[],
  finalHomeRuns: number,
  finalAwayRuns: number,
  regulationInnings: number = REGULATION_INNINGS
): SuggestedPitchingDecisions {
  if (finalHomeRuns === finalAwayRuns) return NONE;
  const winner: Side = finalHomeRuns > finalAwayRuns ? "home" : "away";
  const loser = otherSide(winner);

  const ordered = sortPasChronological(
    pas.filter((p) => p.game_id === game.id && (p.inning_half === "top" || p.inning_half === "bottom"))
  );
  if (ordered.length === 0) return NONE;

  const score: Record<Side, number> = { home: 0, away: 0 };
  /** Pitcher currently on the mound for each side (starter until we see a PA). */
  const current: Record<Side, string | null> = {
    home: game.starting_pitcher_home_id ?? null,
    away: game.starting_pitcher_away_id ?? null,
  };
  /** Pitchers in order of appearance for the winning side, with outs recorded and the lead when they entered. */
  const winnerPitchers: { id: string; outs: number; leadAtEntry: number }[] = [];
  const winnerPitcherIndex = new Map<string, number>();

  let winPitcherAtLead: string | null = null;
  let lossPitcherAtLead: string | null = null;

  const noteWinnerPitcher = (id: string) => {
    if (winnerPitcherIndex.has(id)) return;
    winnerPitcherIndex.set(id, winnerPitchers.length);
    winnerPitchers.push({ id, outs: 0, leadAtEntry: score[winner] - score[loser] });
  };
  if (current[winner]) noteWinnerPitcher(current[winner]!);

  for (const pa of ordered) {
    const defense: Side = pa.inning_half === "top" ? "home" : "away";
    const offense = otherSide(defense);
    if (pa.pitcher_id) current[defense] = pa.pitcher_id;
    if (defense === winner && current[winner]) noteWinnerPitcher(current[winner]!);

    // Each run, in scoring order, with the pitcher it is charged to.
    const scorers = pa.runs_scored_player_ids ?? [];
    const runCount = runsOnPaForLinescore(pa);
    for (let i = 0; i < runCount; i++) {
      const chargedTo = scorers[i] ? pitcherChargedForScoredRun(pa, scorers[i]!) : pa.pitcher_id ?? null;
      const wasLeading = score[winner] > score[loser];
      score[offense] += 1;
      const isLeading = score[winner] > score[loser];
      if (offense === winner && !wasLeading && isLeading) {
        // Winner takes the lead (may be given back later; the last one counts).
        winPitcherAtLead = current[winner];
        lossPitcherAtLead = chargedTo ?? current[loser];
      } else if (offense === loser && !isLeading) {
        winPitcherAtLead = null;
        lossPitcherAtLead = null;
      }
    }

    if (defense === winner && current[winner]) {
      const idx = winnerPitcherIndex.get(current[winner]!);
      if (idx != null) winnerPitchers[idx]!.outs += outsRecordedAgainstPitcher(pa.result);
    }
  }

  let winningPitcherId = winPitcherAtLead;
  const starter = winnerPitchers[0];
  if (winningPitcherId && starter && winningPitcherId === starter.id && starter.outs < starterMinimumOuts(regulationInnings)) {
    const relievers = winnerPitchers.slice(1);
    if (relievers.length > 0) {
      winningPitcherId = relievers.reduce((best, p) => (p.outs > best.outs ? p : best)).id;
    }
  }

  const finisher = winnerPitchers[winnerPitchers.length - 1];
  const savePitcherId =
    finisher &&
    finisher.id !== winningPitcherId &&
    finisher.leadAtEntry > 0 &&
    (finisher.leadAtEntry <= 3 || finisher.outs >= 9)
      ? finisher.id
      : null;

  return { winningPitcherId, losingPitcherId: lossPitcherAtLead, savePitcherId };
}
