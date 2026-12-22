import type { Game } from "./types";
import { ourTeamName } from "./opponentUtils";

/**
 * Pre-fills "your club" when adding a game so you do not re-type it every time.
 * The club picked in the sidebar wins; then `NEXT_PUBLIC_CLUB_TEAM_NAME`; otherwise the club
 * name from the most recently dated game, if any.
 */
export function defaultClubTeamNameFromGames(games: Game[], activeClubName?: string): string {
  if (activeClubName?.trim()) return activeClubName.trim();
  const fromEnv = (process.env.NEXT_PUBLIC_CLUB_TEAM_NAME ?? "").trim();
  if (fromEnv) return fromEnv;
  const sorted = [...games].sort(
    (a, b) => (b.date ?? "").localeCompare(a.date ?? "") || (b.id ?? "").localeCompare(a.id ?? "")
  );
  const latest = sorted[0];
  return latest ? ourTeamName(latest).trim() : "";
}
