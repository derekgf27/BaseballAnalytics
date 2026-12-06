"use client";

export interface BenchPanelProps {
  benchPlayers?: Array<{ id: string; name: string; jersey?: string | null; position?: string | null; bats?: string | null }>;
}

/** Players not in today's lineup. Hidden when there is no bench to show. */
export function BenchPanel({ benchPlayers = [] }: BenchPanelProps) {
  if (benchPlayers.length === 0) return null;

  return (
    <section className="neo-card p-4">
      <div className="section-label mb-2">Bench</div>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {benchPlayers.map((p) => (
          <li key={p.id} className="rounded border border-[var(--neo-border)] bg-[var(--neo-bg-elevated)]/35 px-3 py-2 text-sm">
            <div className="truncate font-medium text-[var(--neo-text)]">{p.name}</div>
            <div className="mt-0.5 text-xs text-[var(--neo-text-muted)]">
              {p.jersey ? `#${p.jersey} · ` : ""}
              {p.position ?? "—"} · {p.bats ?? "—"}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
