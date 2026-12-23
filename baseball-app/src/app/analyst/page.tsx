import { cache, Suspense } from "react";
import { PlayersToWatchCard } from "@/components/analyst/PlayersToWatchCard";
import { getCachedGames, getCachedPlayers } from "@/lib/db/cachedQueries";
import {
  getGameLineup,
  getPlayersToWatchInput,
  getTeamBattingStats,
  getTeamPitchingStats,
  getActiveLeagueConstants,
} from "@/lib/db/queries";
import { selectPlayersToWatch } from "@/lib/playersToWatch";
import { fmtDecimalNoLeadingZero, fmtPitchDecimal } from "@/lib/format";
import { fetchInsightsDashboard } from "@/lib/insights";
import { applyLeague } from "@/lib/compute/applyLeague";
import { isClubRosterPlayer, isPitcherPlayer } from "@/lib/opponentUtils";
import { teamTodayIsoDate } from "@/lib/teamDate";
import { analystLineupHref, analystRecordHref } from "@/lib/analystRoutes";
import { recentResults, summarizeSeason, upcomingGames } from "@/lib/dashboard/seasonSummary";
import type { BattingStats, PitchingStats } from "@/lib/types";
import { InsightsPageClient, InsightsSummary } from "./insights/InsightsPageClient";
import {
  FullStatsLink,
  GamesListCard,
  GetStartedCard,
  KeyStatsCard,
  NextGameCard,
  SeasonCard,
  type SetupStep,
  type StatTileData,
} from "./DashboardSections";

/** One insights fetch per request, shared by the summary at the top and the details at the bottom. */
const getInsights = cache(async () =>
  applyLeague(await fetchInsightsDashboard(), await getActiveLeagueConstants())
);

async function DashboardInsightsSummary() {
  return <InsightsSummary dashboard={await getInsights()} />;
}

async function DashboardInsightsDetails() {
  return <InsightsPageClient dashboard={await getInsights()} />;
}

const avg = (v: number | undefined) => (v != null && !Number.isNaN(v) ? fmtDecimalNoLeadingZero(v, 3) : "—");
const pct = (v: number | undefined | null) => (v != null && !Number.isNaN(v) ? `${(v * 100).toFixed(1)}%` : "—");

function battingTiles(s: BattingStats | null): StatTileData[] {
  return [
    { label: "AVG", value: avg(s?.avg) },
    { label: "OBP", value: avg(s?.obp) },
    { label: "SLG", value: avg(s?.slg) },
    { label: "OPS", value: avg(s?.ops) },
    { label: "K%", value: pct(s?.kPct), title: "Strikeouts per plate appearance" },
    { label: "BB%", value: pct(s?.bbPct), title: "Walks per plate appearance" },
  ];
}

function pitchingTiles(s: PitchingStats | null): StatTileData[] {
  const hasIp = (s?.ip ?? 0) > 0;
  const rate = (v: number | undefined) => (s && hasIp && v != null && !Number.isNaN(v) ? fmtPitchDecimal(v, 2) : "—");
  return [
    { label: "ERA", value: rate(s?.era) },
    { label: "WHIP", value: rate(s?.whip) },
    { label: "FIP", value: rate(s?.fip) },
    { label: "K%", value: pct(s?.rates.kPct), title: "Strikeouts per batter faced" },
    { label: "BB%", value: pct(s?.rates.bbPct), title: "Walks per batter faced" },
    { label: "Strike%", value: pct(s?.rates.strikePct), title: "Strikes per pitch" },
  ];
}

export default async function AnalystDashboard() {
  const [games, players] = await Promise.all([getCachedGames(), getCachedPlayers()]);
  const today = teamTodayIsoDate();
  const season = summarizeSeason(games);
  const upcoming = upcomingGames(games, today);
  const nextGame = upcoming[0] ?? null;
  const clubPlayers = players.filter(isClubRosterPlayer);
  const hasResults = season.decided > 0;

  const batterIds = clubPlayers.filter((p) => !isPitcherPlayer(p)).map((p) => p.id);
  const pitcherIds = clubPlayers.filter(isPitcherPlayer).map((p) => p.id);

  const [nextLineup, teamBatting, teamPitching, watchInput] = await Promise.all([
    nextGame ? getGameLineup(nextGame.id) : Promise.resolve([]),
    hasResults && batterIds.length > 0 ? getTeamBattingStats(batterIds) : Promise.resolve(null),
    hasResults && pitcherIds.length > 0 ? getTeamPitchingStats(pitcherIds) : Promise.resolve(null),
    hasResults ? getPlayersToWatchInput() : Promise.resolve(null),
  ]);
  const ourLineupCount = nextGame ? nextLineup.filter((s) => s.side === nextGame.our_side).length : 0;

  const setupSteps: SetupStep[] = [
    {
      title: "Add your players",
      detail: "Build the club roster with positions and handedness.",
      done: clubPlayers.length > 0,
      href: "/analyst/roster",
      action: "Open Roster",
    },
    {
      title: "Add a game",
      detail: "Schedule the opponent, date and home/away.",
      done: games.length > 0,
      href: "/analyst/games",
      action: "Add game",
    },
    {
      title: "Set the lineup",
      detail: "Pick the batting order for your next game.",
      done: ourLineupCount > 0,
      href: nextGame ? analystLineupHref(nextGame.id) : "/analyst/lineup",
      action: "Set lineup",
    },
    {
      title: "Record and finalize the game",
      detail: "Log each plate appearance, then finalize with the final score.",
      done: hasResults,
      href: nextGame ? analystRecordHref(nextGame.id) : "/analyst/games",
      action: "Record",
    },
  ];

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--text)]">Dashboard</h1>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <NextGameCard game={nextGame} isToday={nextGame?.date === today} ourLineupCount={ourLineupCount} />
        <SeasonCard summary={season} />
      </div>

      {!hasResults ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-start">
          <GetStartedCard steps={setupSteps} />
          {upcoming.length > 1 ? <GamesListCard upcoming={upcoming.slice(1, 4)} recent={[]} /> : null}
        </div>
      ) : (
        <>
          <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-[var(--bg-card)]" aria-hidden />}>
            <DashboardInsightsSummary />
          </Suspense>

          <div className="grid gap-4 lg:grid-cols-2">
            <KeyStatsCard title="Team batting" tiles={battingTiles(teamBatting)} footer={<FullStatsLink />} />
            <KeyStatsCard title="Team pitching" tiles={pitchingTiles(teamPitching)} footer={<FullStatsLink />} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
            <PlayersToWatchCard rows={watchInput ? selectPlayersToWatch(watchInput) : []} />
            <GamesListCard upcoming={upcoming.slice(1, 4)} recent={recentResults(games, 3)} />
          </div>

          <Suspense fallback={<p className="py-8 text-center text-sm text-[var(--text-muted)]">Loading insights…</p>}>
            <DashboardInsightsDetails />
          </Suspense>
        </>
      )}
    </div>
  );
}
