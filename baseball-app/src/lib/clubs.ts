/**
 * Clubs whose data the app keeps. Each club's players, games, opponents and lineup templates are
 * kept apart by the `club` column (see supabase/migrations/20261222_club_scope.sql); the sidebar
 * switch picks which one every page shows.
 *
 * Adding a club: add it here and to the `club in (...)` check in a new migration.
 */
export const CLUBS = [
  { id: "mets", name: "New York Mets", shortName: "Mets", abbr: "NYM" },
  { id: "leones", name: "Leones de Ponce", shortName: "Leones", abbr: "PON" },
] as const;

export type ClubId = (typeof CLUBS)[number]["id"];
export type Club = (typeof CLUBS)[number];

/** Existing data predates clubs and belongs to the Mets. */
export const DEFAULT_CLUB_ID: ClubId = "mets";

/** Cookie that remembers the club picked in the sidebar. */
export const CLUB_COOKIE = "ba_club";

export function isClubId(value: unknown): value is ClubId {
  return typeof value === "string" && CLUBS.some((c) => c.id === value);
}

/** Any stored value to a known club; unknown or missing → the default club. */
export function parseClubId(value: unknown): ClubId {
  return isClubId(value) ? value : DEFAULT_CLUB_ID;
}

export function clubById(id: ClubId): Club {
  return CLUBS.find((c) => c.id === id) ?? CLUBS[0];
}

/** Pages about one game, player or opponent: switching clubs goes back to their list. */
const DETAIL_ROUTE_PARENTS = ["/analyst/games", "/analyst/roster", "/analyst/opponents", "/coach/players"];

/**
 * Where to land after switching clubs. Query strings are dropped (they hold ids from the old
 * club, e.g. `?gameId=`), and a detail page goes back to its list.
 */
export function clubSwitchDestination(pathname: string): string {
  const path = pathname || "/";
  for (const parent of DETAIL_ROUTE_PARENTS) {
    if (path.startsWith(`${parent}/`)) return parent;
  }
  return path;
}
