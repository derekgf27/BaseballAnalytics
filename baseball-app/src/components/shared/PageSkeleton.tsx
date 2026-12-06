/** Placeholder shown by `loading.tsx` while a server page fetches its data. */
export function PageSkeleton({ label, blocks = 3 }: { label: string; blocks?: number }) {
  return (
    <div role="status" aria-label={label} className="space-y-4">
      <span className="sr-only">{label}</span>
      <div className="h-9 w-48 animate-pulse rounded-lg bg-[var(--bg-card)]" />
      <div className="h-4 w-72 max-w-full animate-pulse rounded bg-[var(--bg-card)]" />
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: blocks }, (_, i) => (
          <div
            key={i}
            className={`animate-pulse rounded-lg border border-[var(--border)] bg-[var(--bg-card)] ${i === 0 ? "h-48 lg:col-span-2" : "h-40"}`}
          />
        ))}
      </div>
    </div>
  );
}
