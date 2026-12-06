"use client";

import Link from "next/link";
import { useState } from "react";
import { normalizeInsightsDashboard } from "@/lib/insights/dashboard";
import type { InsightsDashboard } from "@/lib/insights";
import {
  ActionCenterPanel,
  AlertsFeedPanel,
  DashboardMetaBar,
  DrillDownPanel,
  ExecutiveSummaryPanel,
  HotColdPlayersPanel,
  PitchCenterPanel,
  Section,
  TeamStoryPanel,
  TeamTrendsPanel,
} from "./InsightsDashboardUi";

/** Whether the insights engine has anything to show yet. */
export function insightsHaveContent(dashboard: InsightsDashboard): boolean {
  return (
    dashboard.kpis.length > 0 ||
    dashboard.pitchCenter.arsenal.length > 0 ||
    dashboard.teamStory.length > 0 ||
    dashboard.alertsFeed.length > 0 ||
    dashboard.playerTrends.hottestHitters.length > 0
  );
}

/** Top of the dashboard: team health score plus the biggest positive, biggest concern and next action. */
export function InsightsSummary({ dashboard: rawDashboard }: { dashboard: InsightsDashboard }) {
  const dashboard = normalizeInsightsDashboard(rawDashboard);
  if (!insightsHaveContent(dashboard)) return null;
  return <ExecutiveSummaryPanel summary={dashboard.executive} />;
}

/** Bottom of the dashboard: the detailed insights sections and the alerts feed. */
export function InsightsPageClient({ dashboard: rawDashboard }: { dashboard: InsightsDashboard }) {
  const dashboard = normalizeInsightsDashboard(rawDashboard);
  const [dismissedAlerts, setDismissedAlerts] = useState<Set<string>>(() => new Set());

  if (!insightsHaveContent(dashboard)) return null;

  const dismissAlert = (id: string) => {
    setDismissedAlerts((prev) => new Set(prev).add(id));
  };

  return (
    <section id="insights" aria-labelledby="insights-heading" className="scroll-mt-6 pb-14 pt-4">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
        <div>
          <h2 id="insights-heading" className="section-label">
            More insights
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

      <div className="mt-8 lg:grid lg:grid-cols-[1fr_17rem] lg:items-start lg:gap-8 xl:grid-cols-[1fr_19rem]">
        <div className="min-w-0 space-y-10">
          <Section title="Action center" subtitle="What should coaches do next?">
            <ActionCenterPanel actionCenter={dashboard.actionCenter} />
          </Section>

          <Section title="Team trends" subtitle="Last 3 games vs prior sample">
            <TeamTrendsPanel kpis={dashboard.kpis} />
          </Section>

          <Section title="Hot & cold players" subtitle="Who is driving results?">
            <HotColdPlayersPanel trends={dashboard.playerTrends} />
          </Section>

          <Section title="Pitch intelligence" subtitle="Which pitch types are working?">
            <PitchCenterPanel center={dashboard.pitchCenter} />
          </Section>

          <Section title="Team story" subtitle="Analytics summary in plain language">
            <TeamStoryPanel items={dashboard.teamStory} />
          </Section>

          <Section title="Detailed analytics" subtitle="Pitch mix and full player trend lines">
            <DrillDownPanel drillDown={dashboard.drillDown} />
          </Section>
        </div>

        <aside className="mt-10 lg:sticky lg:top-6 lg:mt-0 lg:self-start">
          <AlertsFeedPanel alerts={dashboard.alertsFeed} dismissed={dismissedAlerts} onDismiss={dismissAlert} />
        </aside>
      </div>
    </section>
  );
}
