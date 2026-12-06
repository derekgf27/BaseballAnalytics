import type { ReactNode } from "react";
import Link from "next/link";
import { Flame, Target, TriangleAlert } from "lucide-react";
import { fmtDecimalNoLeadingZero } from "@/lib/format";
import { analystPlayerProfileHref } from "@/lib/analystRoutes";
import { SMALL_SAMPLE_GAMES } from "@/lib/dashboard/seasonSummary";
import type {
  ActionItem,
  ExecutiveSummary,
  InsightsDashboard,
  KpiCard,
  PitchArsenalCard,
  PitchIntelligenceCenter,
  PitcherTrendTableRow,
  PlayerTrendsSection,
} from "@/lib/insights";

// ---------------------------------------------------------------------------
// Layout helpers
// ---------------------------------------------------------------------------

export function Section({
  title,
  subtitle,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={className}>
      <h3 className="font-display text-lg font-semibold tracking-tight text-[var(--text)]">{title}</h3>
      {subtitle ? <p className="mt-1 text-xs text-[var(--text-muted)]">{subtitle}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function fmtPitchPct(n: number | null): string {
  return n != null ? `${Math.round(n * 100)}%` : "—";
}

// ---------------------------------------------------------------------------
// Summary callouts (top of the dashboard)
// ---------------------------------------------------------------------------

function Callout({
  tone,
  icon,
  label,
  headline,
  detail,
}: {
  tone: string;
  icon: ReactNode;
  label: string;
  headline: string;
  detail?: string;
}) {
  return (
    <div className={`rounded-lg border p-4 ${tone}`}>
      <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider">
        {icon}
        {label}
      </p>
      <p className="mt-2 text-sm font-semibold leading-snug text-[var(--text)]">{headline}</p>
      {detail ? <p className="mt-1 text-xs text-[var(--text-muted)]">{detail}</p> : null}
    </div>
  );
}

const CALLOUT_ICON = "h-3.5 w-3.5";

export function executiveHasContent(summary: ExecutiveSummary): boolean {
  return Boolean(summary.biggestPositive || summary.biggestConcern || summary.immediateRecommendation);
}

/** Biggest positive, biggest concern and the next action. Callouts with nothing to say are left out. */
export function ExecutiveSummaryPanel({ summary }: { summary: ExecutiveSummary }) {
  const callouts: ReactNode[] = [];
  if (summary.biggestPositive) {
    callouts.push(
      <Callout
        key="pos"
        tone="border-emerald-500/20 bg-emerald-500/10 [&>p:first-child]:text-emerald-400"
        icon={<Flame className={CALLOUT_ICON} strokeWidth={2.25} aria-hidden />}
        label="Biggest positive"
        headline={summary.biggestPositive.headline}
        detail={summary.biggestPositive.detail}
      />
    );
  }
  if (summary.biggestConcern) {
    callouts.push(
      <Callout
        key="neg"
        tone="border-[var(--danger)]/25 bg-[var(--danger-dim)] [&>p:first-child]:text-[var(--danger)]"
        icon={<TriangleAlert className={CALLOUT_ICON} strokeWidth={2.25} aria-hidden />}
        label="Biggest concern"
        headline={summary.biggestConcern.headline}
        detail={summary.biggestConcern.detail}
      />
    );
  }
  if (summary.immediateRecommendation) {
    callouts.push(
      <Callout
        key="next"
        tone="border-[var(--accent)]/30 bg-[var(--accent)]/10 [&>p:first-child]:text-[var(--accent)]"
        icon={<Target className={CALLOUT_ICON} strokeWidth={2.25} aria-hidden />}
        label="Do this next"
        headline={summary.immediateRecommendation}
      />
    );
  }
  if (callouts.length === 0) return null;

  const cols = callouts.length === 3 ? "md:grid-cols-3" : callouts.length === 2 ? "md:grid-cols-2" : "";
  return <div className={`grid gap-3 ${cols}`}>{callouts}</div>;
}

// ---------------------------------------------------------------------------
// Coach actions
// ---------------------------------------------------------------------------

function ActionCard({ title, items }: { title: string; items: ActionItem[] }) {
  return (
    <div className="card-tech flex flex-col rounded-lg border">
      <div className="border-b border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3">
        <h4 className="section-label">{title}</h4>
      </div>
      <ul className="divide-y divide-[var(--border)]">
        {items.map((item) => (
          <li key={item.id} className="px-4 py-3.5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-medium leading-snug text-[var(--text)]">{item.action}</p>
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
                  item.priority === "high"
                    ? "bg-[var(--accent)]/20 text-[var(--accent)]"
                    : item.priority === "medium"
                      ? "bg-[var(--bg-elevated)] text-[var(--text-muted)]"
                      : "text-[var(--text-muted)]"
                }`}
              >
                {item.priority}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">{item.reason}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function actionGroups(actionCenter: InsightsDashboard["actionCenter"]) {
  return [
    { title: "Offense", items: actionCenter.offensive },
    { title: "Pitching", items: actionCenter.pitching },
    { title: "Defense", items: actionCenter.defensive },
  ].filter((g) => g.items.length > 0);
}

export function actionCenterHasItems(actionCenter: InsightsDashboard["actionCenter"]): boolean {
  return actionGroups(actionCenter).length > 0;
}

/** Only areas that have actions get a column. */
export function ActionCenterPanel({ actionCenter }: { actionCenter: InsightsDashboard["actionCenter"] }) {
  const groups = actionGroups(actionCenter);
  const cols = groups.length === 3 ? "lg:grid-cols-3" : groups.length === 2 ? "lg:grid-cols-2" : "";
  return (
    <div className={`grid gap-4 ${cols}`}>
      {groups.map((g) => (
        <ActionCard key={g.title} title={g.title} items={g.items} />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Last-3-games trends
// ---------------------------------------------------------------------------

function TrendTile({ kpi }: { kpi: KpiCard }) {
  const arrow = kpi.direction === "up" ? "↑" : kpi.direction === "down" ? "↓" : "→";
  const diffColor =
    kpi.positive === null
      ? "text-[var(--text-muted)]"
      : kpi.positive
        ? "text-[var(--success)]"
        : "text-[var(--danger)]";

  return (
    <article className="card-tech rounded-lg border p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">{kpi.metric}</p>
      <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[var(--text)]">{kpi.current}</p>
      <div className="mt-2 flex items-center justify-between gap-2 text-xs">
        <span className="text-[var(--text-muted)]">Before {kpi.previous}</span>
        <span className={`font-mono text-sm font-bold tabular-nums ${diffColor}`}>
          {arrow} {kpi.diffLabel}
        </span>
      </div>
    </article>
  );
}

export function TrendTiles({ kpis }: { kpis: KpiCard[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {kpis.map((kpi) => (
        <TrendTile key={kpi.metric} kpi={kpi} />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pitcher trends (hitters live in Players to watch)
// ---------------------------------------------------------------------------

function PitcherTable({ title, rows, accent }: { title: string; rows: PitcherTrendTableRow[]; accent: string }) {
  return (
    <div className="card-tech overflow-hidden rounded-lg border">
      <div className={`border-b px-4 py-3 ${accent}`}>
        <h4 className="section-label">{title}</h4>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-[var(--border)] text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
            <th className="px-4 py-2 text-left font-semibold">Player</th>
            <th className="px-4 py-2 text-right font-semibold">ERA</th>
            <th className="px-4 py-2 text-right font-semibold">WHIP</th>
            <th className="hidden px-4 py-2 text-right font-semibold md:table-cell">Strike%</th>
            <th className="px-4 py-2 text-right font-semibold">Trend</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]">
          {rows.map((row) => (
            <tr key={row.playerId} className="hover:bg-[var(--bg-elevated)]/50">
              <td className="px-4 py-2.5">
                <Link
                  href={analystPlayerProfileHref(row.playerId)}
                  className="font-medium text-[var(--text)] hover:text-[var(--accent)]"
                >
                  {row.name}
                </Link>
              </td>
              <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.era}</td>
              <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.whip}</td>
              <td className="hidden px-4 py-2.5 text-right font-mono tabular-nums md:table-cell">
                {row.strikePct ?? "—"}
              </td>
              <td
                className={`px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums ${row.trendImproved ? "text-[var(--success)]" : "text-[var(--danger)]"}`}
              >
                {row.trendLabel}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function pitcherTrendsHaveRows(trends: PlayerTrendsSection): boolean {
  return trends.hottestPitchers.length > 0 || trends.strugglingPitchers.length > 0;
}

export function PitcherTrendsPanel({ trends }: { trends: PlayerTrendsSection }) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {trends.hottestPitchers.length > 0 ? (
        <PitcherTable title="On a roll" rows={trends.hottestPitchers} accent="bg-emerald-500/15" />
      ) : null}
      {trends.strugglingPitchers.length > 0 ? (
        <PitcherTable title="Struggling" rows={trends.strugglingPitchers} accent="bg-[var(--danger-dim)]" />
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pitch intelligence (only when pitches have been tracked)
// ---------------------------------------------------------------------------

function PitchMixTable({ rows }: { rows: PitchArsenalCard[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[560px] text-sm">
        <thead>
          <tr className="border-b bg-[var(--bg-elevated)] text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
            <th className="px-4 py-2 text-left">Pitch</th>
            <th className="px-4 py-2 text-right">Usage</th>
            <th className="px-4 py-2 text-right">AVG vs</th>
            <th className="px-4 py-2 text-right">Whiff</th>
            <th className="px-4 py-2 text-right">Strike</th>
            <th className="px-4 py-2 text-right">2-strike whiff</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)]">
          {rows.map((row) => (
            <tr key={row.pitchType}>
              <td className="px-4 py-2 font-medium text-[var(--text)]">{row.pitchLabel}</td>
              <td className="px-4 py-2 text-right font-mono tabular-nums">{fmtPitchPct(row.usagePct)}</td>
              <td className="px-4 py-2 text-right font-mono tabular-nums">
                {row.avgAgainst != null ? fmtDecimalNoLeadingZero(row.avgAgainst, 3) : "—"}
              </td>
              <td className="px-4 py-2 text-right font-mono tabular-nums">{fmtPitchPct(row.whiffPct)}</td>
              <td className="px-4 py-2 text-right font-mono tabular-nums">{fmtPitchPct(row.strikePct)}</td>
              <td className="px-4 py-2 text-right font-mono tabular-nums">{fmtPitchPct(row.twoStrikeWhiffPct)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function pitchCenterHasData(center: PitchIntelligenceCenter): boolean {
  return center.arsenal.length > 0;
}

export function PitchCenterPanel({ center }: { center: PitchIntelligenceCenter }) {
  return (
    <div className="space-y-5">
      <div className="grid gap-3 md:grid-cols-3">
        {center.bestPitch ? (
          <Callout
            tone="border-emerald-500/25 bg-emerald-500/10 [&>p:first-child]:text-emerald-400"
            icon={null}
            label="Best pitch"
            headline={center.bestPitch.pitchLabel}
            detail={`${center.bestPitch.value} ${center.bestPitch.subtext?.toLowerCase() ?? ""}`.trim()}
          />
        ) : null}
        {center.mostDangerous ? (
          <Callout
            tone="border-[var(--danger)]/25 bg-[var(--danger-dim)] [&>p:first-child]:text-[var(--danger)]"
            icon={null}
            label="Most hittable"
            headline={center.mostDangerous.pitchLabel}
            detail={`${center.mostDangerous.value} avg against`}
          />
        ) : null}
        {center.recommendedAdjustment ? (
          <Callout
            tone="border-[var(--accent)]/25 bg-[var(--accent)]/10 [&>p:first-child]:text-[var(--accent)]"
            icon={null}
            label="Adjustment"
            headline={center.recommendedAdjustment}
          />
        ) : null}
      </div>

      {center.trendKpis.length > 0 ? <TrendTiles kpis={center.trendKpis} /> : null}

      <PitchMixTable rows={center.arsenal} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sample size line
// ---------------------------------------------------------------------------

export function DashboardMetaBar({ meta }: { meta: InsightsDashboard["meta"] }) {
  const small = meta.gameCount < SMALL_SAMPLE_GAMES;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[var(--text-muted)]">
      <span>
        Based on <span className="font-semibold tabular-nums text-[var(--text)]">{meta.gameCount}</span> finished{" "}
        {meta.gameCount === 1 ? "game" : "games"} and{" "}
        <span className="font-semibold tabular-nums text-[var(--text)]">{meta.paCount}</span> plate appearances
      </span>
      {small ? (
        <span
          className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-medium text-amber-500"
          title={`Trends settle down after about ${SMALL_SAMPLE_GAMES} games`}
        >
          Small sample: read trends with care
        </span>
      ) : null}
    </div>
  );
}
