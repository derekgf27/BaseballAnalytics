import { getCachedGames, getCachedPlayers } from "@/lib/db/cachedQueries";
import { getTrackedOpponentNames } from "@/lib/db/queries";
import { canMutateData } from "@/lib/demoMode";
import { getActiveClub } from "@/lib/activeClub";
import { clubById } from "@/lib/clubs";
import { mergeOpponentNameLists, uniqueOpponentNames } from "@/lib/opponentUtils";
import { ChevronDown } from "lucide-react";
import { GamesPageClientGate } from "./GamesPageClientGate";
import { ScheduleCalendar } from "./ScheduleCalendar";

export default async function GamesPage() {
  const [games, players, trackedOpponentNames, club] = await Promise.all([
    getCachedGames(),
    getCachedPlayers(),
    getTrackedOpponentNames(),
    getActiveClub(),
  ]);
  const opponentNames = mergeOpponentNameLists(
    uniqueOpponentNames(games),
    trackedOpponentNames
  );
  const canEdit = canMutateData();
  return (
    <div className="space-y-6">
      <GamesPageClientGate
        initialGames={games}
        initialPlayers={players}
        initialOpponentNames={opponentNames}
        canEdit={canEdit}
        clubTeamName={clubById(club).name}
      />
      {games.length > 0 ? (
        <details className="group">
          <summary className="inline-flex min-h-[44px] cursor-pointer list-none items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-4 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--accent)] [&::-webkit-details-marker]:hidden">
            Calendar view
            <ChevronDown className="h-4 w-4 transition group-open:rotate-180" strokeWidth={2} aria-hidden />
          </summary>
          <div className="mt-3">
            <ScheduleCalendar games={games} />
          </div>
        </details>
      ) : null}
    </div>
  );
}
