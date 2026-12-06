import Link from "next/link";

/** Shared body for `not-found.tsx`: a missing page, game or player. */
export function NotFoundPanel({ homeHref, homeLabel }: { homeHref: string; homeLabel: string }) {
  return (
    <div className="mx-auto mt-10 w-full max-w-md rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-8 text-center">
      <p className="font-mono text-sm text-[var(--text-faint)]">404</p>
      <h1 className="mt-1 font-display text-2xl font-semibold text-[var(--text)]">Not found</h1>
      <p className="mt-3 text-sm leading-relaxed text-[var(--text-muted)]">
        This page, game or player doesn&apos;t exist. It may have been deleted, or the link is wrong.
      </p>
      <Link
        href={homeHref}
        className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[var(--border)] px-5 text-sm font-semibold text-[var(--accent)] transition hover:border-[var(--accent)]"
      >
        {homeLabel}
      </Link>
    </div>
  );
}
