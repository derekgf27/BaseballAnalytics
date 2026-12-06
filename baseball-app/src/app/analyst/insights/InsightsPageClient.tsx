import Link from "next/link";
import { normalizeInsightsDashboard } from "@/lib/insights/dashboard";
import type { InsightsDashboard } from "@/lib/insights";
import {
  ActionCenterPanel,
  actionCenterHasItems,
  DashboardMetaBar,
  ExecutiveSummaryPanel,
  executiveHasContent,
  PitchCenterPanel,
  pitchCenterHasData,
  PitcherTrendsPanel,
  pitcherTrendsHaveRows,
  Section,
  TrendTiles,
} from "./InsightsDashboardUi";

/** Whether the insights engine has anything to show yet. */
export function insightsHaveContent(dashboard: InsightsDashboard): boolean {
  return (
    dashboard.kpis.length > 0 ||
    actionCenterHasItems(dashboard.actionCenter) ||
    pitcherTrendsHaveRows(dashboard.playerTrends) ||
    pitchCenterHasData(dashboard.pitchCenter)
  );
}

/** Top of the dashboard: biggest positive, biggest concern and the next action. */
export function InsightsSummary({ dashboard: rawDashboard }: { dashboard: InsightsDashboard }) {
  const dashboard = normalizeInsightsDashboard(rawDashboard);
  if (!executiveHasContent(dashboard.executive)) return null;
  return <ExecutiveSummaryPanel summary={dashboard.executive} />;
}

/**
 * Bottom of the dashboard. Each fact appears once: hitters are in Players to watch, the next
 * action is in the summary, and sections with no data are left out.
 */
export function InsightsPageClient({ dashboard: rawDashboard }: { dashboard: InsightsDashboard }) {
  const dashboard = normalizeInsightsDashboard(rawDashboard);
  if (!insightsHaveContent(dashboard)) return null;

  return (
    <section id="insights" aria-labelledby="insights-heading" className="scroll-mt-6 pb-14 pt-4">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
        <div>
          <h2 id="insights-heading" className="section-label">
            Insights
          </h2>
          <div className="mt-2">
            <DashboardMetaBar meta={dashboard.meta} />
          </div>
        </div>
        <Link
          href="/reports"
          className="shrink-0 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--text)] transition hover:border-[var(--border-focus)] hover:text-[var(--accent)]"
        >
          Export via Reports →
        </Link>
      </header>

      <div className="mt-8 space-y-10">
        {actionCenterHasItems(dashboard.actionCenter) ? (
          <Section title="More actions" subtitle="Other things coaches can work on">
            <ActionCenterPanel actionCenter={dashboard.actionCenter} />
          </Section>
        ) : null}

        {dashboard.kpis.length > 0 ? (
          <Section title="Last 3 games" subtitle="Team batting compared with the games before">
            <TrendTiles kpis={dashboard.kpis} />
          </Section>
        ) : null}

        {pitcherTrendsHaveRows(dashboard.playerTrends) ? (
          <Section title="Pitcher trends" subtitle="Recent batters faced compared with the season">
            <PitcherTrendsPanel trends={dashboard.playerTrends} />
          </Section>
        ) : null}

        {pitchCenterHasData(dashboard.pitchCenter) ? (
          <Section title="Pitch intelligence" subtitle="Which pitch types are working">
            <PitchCenterPanel center={dashboard.pitchCenter} />
          </Section>
        ) : null}
      </div>
    </section>
  );
}
