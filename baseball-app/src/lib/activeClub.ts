import { cache } from "react";
import { cookies } from "next/headers";
import { CLUB_COOKIE, parseClubId, type ClubId } from "@/lib/clubs";

/**
 * The club picked in the sidebar, for this request (server only). Every list query filters on it
 * and every insert stamps it, so one club's data never shows on the other's pages.
 */
export const getActiveClub = cache(async (): Promise<ClubId> => {
  const store = await cookies();
  return parseClubId(store.get(CLUB_COOKIE)?.value);
});
