"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { CLUB_COOKIE, isClubId } from "@/lib/clubs";

/** Sidebar switch: remember the club and re-render every page for it. */
export async function setActiveClubAction(club: string): Promise<{ ok: boolean }> {
  if (!isClubId(club)) return { ok: false };
  const store = await cookies();
  store.set(CLUB_COOKIE, club, {
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath("/", "layout");
  return { ok: true };
}
