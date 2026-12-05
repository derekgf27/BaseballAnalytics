"use client";

import Link from "next/link";
import { analystGameLogHref, analystGameReviewHref } from "@/lib/analystRoutes";
import type { Game } from "@/lib/types";

/** Title row: draft hint, game links and the shortcuts button (only while recording). */
export function RecordPageHeader({
  gameId,
  isPaDraftDirty,
  onOpenShortcuts,
}: {
  /** Set only when a game is open for recording. */
  gameId: string | null;
  isPaDraftDirty: boolean;
  onOpenShortcuts: () => void;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <h1
          id="record-pas-heading"
          className="font-display text-3xl font-semibold tracking-tight text-[var(--text)]"
        >
          Record
        </h1>
        {gameId ? (
          <>
            <p className="mt-1 max-w-xl text-xs text-[var(--text-muted)]">
              {isPaDraftDirty
                ? "Unsaved PA — your draft is auto-saved in this browser. You may still see a leave warning until you save; Enter records the PA to the server."
                : "PA form auto-saves locally per game while you work."}
            </p>
            <nav className="mt-1 flex flex-wrap gap-x-3 text-xs" aria-label="This game">
              <Link href={analystGameLogHref(gameId)} className="font-medium text-[var(--accent)] hover:underline">
                Edit PAs
              </Link>
              <Link href={analystGameReviewHref(gameId)} className="font-medium text-[var(--accent)] hover:underline">
                Box score
              </Link>
            </nav>
          </>
        ) : null}
      </div>
      {gameId ? (
        <button
          type="button"
          data-record-shortcuts-ignore
          className="font-display flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-[var(--border)] bg-[var(--bg-card)] text-base font-semibold text-[var(--text)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts (?)"
          onClick={onOpenShortcuts}
        >
          ?
        </button>
      ) : null}
    </header>
  );
}

export function RecordNoGameNotice() {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-4 py-6 text-center text-sm text-[var(--text-muted)]">
      <p>
        No game selected. Open <strong className="font-medium text-[var(--text)]">Games</strong> and choose{" "}
        <strong className="font-medium text-[var(--text)]">Record</strong> on a game.
      </p>
      <Link href="/analyst/games" className="mt-3 inline-block font-medium text-[var(--accent)] hover:underline">
        Go to Games →
      </Link>
    </div>
  );
}

/** Shown instead of the PA form once a game is finalized. */
export function RecordLockedNotice({ game }: { game: Game }) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-4 py-10 text-center sm:px-8">
      <p className="font-display text-lg font-semibold text-[var(--text)]">Recording is closed</p>
      <p className="mx-auto mt-3 max-w-lg text-sm text-[var(--text-muted)]">
        This game is finalized (
        <span className="tabular-nums text-[var(--text)]">
          {game.final_score_away ?? "—"}–{game.final_score_home ?? "—"}
        </span>
        ). The PA form is disabled. Use{" "}
        <Link href={analystGameLogHref(game.id)} className="font-medium text-[var(--accent)] hover:underline">
          Edit PAs
        </Link>{" "}
        to edit existing rows, or{" "}
        <Link href={analystGameReviewHref(game.id)} className="font-medium text-[var(--accent)] hover:underline">
          Review
        </Link>{" "}
        for the box score.
      </p>
      <Link
        href="/analyst/games"
        className="mt-6 inline-flex min-h-[44px] items-center rounded-lg border-2 border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--accent)]/50"
      >
        All games
      </Link>
    </div>
  );
}

export function RecordDemoNotice() {
  return (
    <div className="mb-4 rounded-lg border border-amber-600/35 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
      Portfolio demo — explore the Record UI; saves are disabled.
    </div>
  );
}
