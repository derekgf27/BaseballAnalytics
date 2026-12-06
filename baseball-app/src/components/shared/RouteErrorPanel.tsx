"use client";

import Link from "next/link";
import { useEffect } from "react";

/**
 * Shared body for `error.tsx` boundaries: a short message, "Try again" (re-fetches the
 * segment) and a way back. Server errors reach the browser without details; the digest
 * matches the server log entry.
 */
export function RouteErrorPanel({
  error,
  retry,
  homeHref,
  homeLabel,
}: {
  error: unknown;
  retry: () => void;
  homeHref: string;
  homeLabel: string;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest =
    error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;

  return (
    <div role="alert" className="mx-auto mt-10 w-full max-w-md rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-8 text-center">
      <h1 className="font-display text-2xl font-semibold text-[var(--text)]">Something went wrong</h1>
      <p className="mt-3 text-sm leading-relaxed text-[var(--text-muted)]">
        This page couldn&apos;t load. It may be a connection problem with the database. Try again, and if it keeps
        happening, reload the app.
      </p>
      {digest ? (
        <p className="mt-2 text-xs text-[var(--text-faint)]">
          Error ID: <span className="font-mono">{digest}</span>
        </p>
      ) : null}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--bg-base)] transition hover:opacity-90"
        >
          Try again
        </button>
        <Link
          href={homeHref}
          className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[var(--border)] px-5 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--accent)]"
        >
          {homeLabel}
        </Link>
      </div>
    </div>
  );
}
