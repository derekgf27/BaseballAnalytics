import { Suspense } from "react";
import { getCachedPlayers } from "@/lib/db/cachedQueries";
import {
  getPlateAppearancesByBatter,
  getPlateAppearancesByPitcher,
  getBattingStatsWithSplitsForPlayers,
  getPitchingStatsForPlayers,
} from "@/lib/db/queries";
import { isClubRosterPlayer } from "@/lib/opponentUtils";
import { buildAnalystPlayerSpraySplits } from "@/lib/analystPlayerSpraySplits";
import type { AnalystPlayerSpraySplits } from "@/lib/analystPlayerSpraySplits";
import type { BattingStatsWithSplits, PitchingStatsWithSplits } from "@/lib/types";
import { PlayerCompareClientGate } from "@/app/analyst/compare-players/PlayerCompareClientGate";

export default async function CoachComparePlayersPage({
  searchParams,
}: {
  searchParams: Promise<{ p1?: string; p2?: string; scope?: string }>;
}) {
  const { p1, p2 } = await searchParams;
  const players = await getCachedPlayers();
  const roster = players.filter(isClubRosterPlayer);

  const playerA = p1 ? roster.find((p) => p.id === p1) ?? null : null;
  const playerB = p2 ? roster.find((p) => p.id === p2) ?? null : null;

  /** Spray splits from this player's PAs as batter and as pitcher. */
  const spraysFor = async (p: typeof playerA): Promise<AnalystPlayerSpraySplits | null> => {
    if (!p) return null;
    const [asBatter, asPitcher] = await Promise.all([
      getPlateAppearancesByBatter(p.id),
      getPlateAppearancesByPitcher(p.id),
    ]);
    return buildAnalystPlayerSpraySplits(p, players, asBatter, asPitcher);
  };

  // Stats and spray data are independent — load them all at once.
  const ids = [playerA?.id, playerB?.id].filter(Boolean) as string[];
  const [statsMap, pitchMap, sprayA, sprayB] = await Promise.all([
    ids.length > 0
      ? getBattingStatsWithSplitsForPlayers(ids)
      : Promise.resolve({} as Record<string, BattingStatsWithSplits>),
    ids.length > 0
      ? getPitchingStatsForPlayers(ids)
      : Promise.resolve({} as Record<string, PitchingStatsWithSplits>),
    spraysFor(playerA),
    spraysFor(playerB),
  ]);
  const battingA = playerA ? (statsMap[playerA.id] ?? null) : null;
  const battingB = playerB ? (statsMap[playerB.id] ?? null) : null;
  const pitchingA = playerA ? (pitchMap[playerA.id] ?? null) : null;
  const pitchingB = playerB ? (pitchMap[playerB.id] ?? null) : null;

  return (
    <Suspense
      fallback={<div className="animate-pulse rounded-lg bg-[var(--bg-card)] p-8" aria-hidden />}
    >
      <PlayerCompareClientGate
        roster={roster}
        playerA={playerA}
        playerB={playerB}
        battingA={battingA}
        battingB={battingB}
        pitchingA={pitchingA}
        pitchingB={pitchingB}
        sprayA={sprayA}
        sprayB={sprayB}
      />
    </Suspense>
  );
}
