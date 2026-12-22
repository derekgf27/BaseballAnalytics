"use client";

import { usePathname } from "next/navigation";
import { useTransition } from "react";
import { setActiveClubAction } from "@/app/actions/club";
import { CLUBS, clubById, clubSwitchDestination, type ClubId } from "@/lib/clubs";

/**
 * Mets | Leones switch at the top of the sidebar. Every page shows only the picked club's data.
 * Switching reloads the page so no screen keeps the other club's rows in memory.
 */
export function ClubSwitcher({ club, collapsed }: { club: ClubId; collapsed: boolean }) {
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const active = clubById(club);

  if (collapsed) {
    return (
      <div className="flex justify-center border-b border-[var(--border)] px-2 py-2">
        <span
          className="rounded-md border border-[var(--accent)]/50 px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-[var(--accent)]"
          title={`Showing ${active.name}. Expand the sidebar to switch clubs.`}
        >
          {active.abbr}
        </span>
      </div>
    );
  }

  const choose = (next: ClubId) => {
    if (next === club || pending) return;
    startTransition(async () => {
      const res = await setActiveClubAction(next);
      if (res.ok) window.location.assign(clubSwitchDestination(pathname));
    });
  };

  return (
    <div className="border-b border-[var(--border)] px-3 py-2.5">
      <div
        role="radiogroup"
        aria-label="Club"
        className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-base)] p-1"
      >
        {CLUBS.map((c) => {
          const selected = c.id === club;
          return (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={pending}
              onClick={() => choose(c.id)}
              title={c.name}
              className={`min-h-[36px] rounded-md px-2 text-sm font-semibold transition ${
                selected
                  ? "bg-[var(--accent)] text-[var(--bg-base)]"
                  : "text-[var(--text-muted)] hover:bg-white/[0.06] hover:text-[var(--text)]"
              } disabled:cursor-wait`}
            >
              {c.shortName}
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 truncate text-xs text-[var(--text-muted)]" aria-live="polite">
        {pending ? "Switching…" : active.name}
      </p>
    </div>
  );
}
