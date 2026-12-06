import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { PlayersToWatchCard } from "@/components/analyst/PlayersToWatchCard";
import { getCachedGames, getCachedPlayers } from "@/lib/db/cachedQueries";
import {
  getPlayersToWatchInput,
  getTeamBattingStats,
  getTeamBattingStatsRisp,
  getTeamPitchingStats,
} from "@/lib/db/queries";
import { selectPlayersToWatch } from "@/lib/playersToWatch";
import { computeTeamRecordFromGames, formatTeamRecordString, isGameFinalized } from "@/lib/gameRecord";
import { fmtDecimalNoLeadingZero, fmtPitchDecimal, formatDateMMDDYYYY, formatPPa } from "@/lib/format";
import { ScheduleCalendarGate } from "./ScheduleCalendarGate";
import { InsightsPageClient } from "./insights/InsightsPageClient";
import { fetchInsightsDashboard } from "@/lib/insights";
import { isClubRosterPlayer, isPitcherPlayer } from "@/lib/opponentUtils";
import type { Game } from "@/lib/types";
import { teamTodayIsoDate } from "@/lib/teamDate";
import { analystRecordHref } from "@/lib/analystRoutes";

function formatAvgLike(val: number): string {
  return fmtDecimalNoLeadingZero(val, 3);
}

/** K% / BB% stored as 0–1 in BattingStats */
function formatPctRate(val: number | undefined): string {
  if (val === undefined || Number.isNaN(val)) return "—";
  return `${(val * 100).toFixed(1)}%`;
}

/** ERA / WHIP / FIP — hide when no innings pitched. */
function formatEraLike(val: number, hasIp: boolean): string {
  if (!hasIp || Number.isNaN(val)) return "—";
  return fmtPitchDecimal(val, 2);
}

/** Dashboard team-stats group: four tiles per row at every width, so no group wraps. */
function StatRow({ children }: { children: ReactNode }) {
  return (
    <dl className="mt-2 grid grid-cols-4 gap-1.5 tabular-nums sm:gap-2">{children}</dl>
  );
}

function StatPair({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] px-2 py-2 sm:px-2.5">
      <dt className="truncate text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)] sm:text-[11px]">{label}</dt>
      <dd className="mt-0.5 text-base font-semibold leading-tight text-[var(--accent)]">{value}</dd>
      {note ? <dd className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">{note}</dd> : null}
    </div>
  );
}

/** Opponent label: "vs Team" at home, "@ Team" away. */
/** Insights section: loaded separately so the stats above render without waiting for it. */
async function DashboardInsights() {
  const dashboard = await fetchInsightsDashboard();
  return <InsightsPageClient dashboard={dashboard} />;
}

function getOpponentLabel(game: Game): string {
  const opponent = game.our_side === "home" ? game.away_team : game.home_team;
  return game.our_side === "home" ? `vs ${opponent}` : `@ ${opponent}`;
}

/** First game still to be played or recorded (`date` >= today in the team's time zone, not finalized), or null. */
function getNextGame(games: Game[], today: string): Game | null {
  const sorted = [...games].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.find((g) => g.date >= today && !isGameFinalized(g)) ?? null;
}

export default async function AnalystDashboard() {
  const [games, players] = await Promise.all([getCachedGames(), getCachedPlayers()]);
  const teamRecord = computeTeamRecordFromGames(games);
  const recordLabel = formatTeamRecordString(teamRecord);
  const decidedGames = games.filter(
    (g) =>
      g.final_score_home != null &&
      g.final_score_away != null &&
      !Number.isNaN(g.final_score_home) &&
      !Number.isNaN(g.final_score_away)
  );
  const runsPerGame =
    decidedGames.length > 0
      ? decidedGames.reduce(
          (sum, g) => sum + (g.our_side === "home" ? (g.final_score_home ?? 0) : (g.final_score_away ?? 0)),
          0
        ) / decidedGames.length
      : null;
  const clubPlayers = players.filter(isClubRosterPlayer);
  const today = teamTodayIsoDate();
  const nextGame = getNextGame(games, today);
  const nextGameIsToday = nextGame?.date === today;
  const battingStatsPlayerIds = clubPlayers
    .filter((p) => !isPitcherPlayer(p))
    .map((p) => p.id);
  const pitchingStatsPlayerIds = clubPlayers.filter(isPitcherPlayer).map((p) => p.id);
  const [teamStats, teamStatsRisp, teamPitchingStats, watchInput] = await Promise.all([
    battingStatsPlayerIds.length > 0 ? getTeamBattingStats(battingStatsPlayerIds) : Promise.resolve(null),
    battingStatsPlayerIds.length > 0 ? getTeamBattingStatsRisp(battingStatsPlayerIds) : Promise.resolve(null),
    pitchingStatsPlayerIds.length > 0 ? getTeamPitchingStats(pitchingStatsPlayerIds) : Promise.resolve(null),
    getPlayersToWatchInput(),
  ]);
  const watchRows = selectPlayersToWatch(watchInput);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--text)]">
          Dashboard
        </h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Quick access to recording, games, players, and reports.
        </p>
      </div>

      {/* Primary CTA + stats row */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card-tech flex flex-col justify-center rounded-lg border p-4">
          <span className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Win - Loss
          </span>
          <span className="mt-2 text-2xl font-bold tabular-nums text-[var(--text)]">
            {recordLabel ?? "—"}
          </span>
        </div>
        <div className="card-tech flex flex-col justify-center rounded-lg border p-4">
          <span className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Runs per game
          </span>
          <span className="mt-2 text-2xl font-bold tabular-nums text-[var(--accent)]">
            {runsPerGame != null ? runsPerGame.toFixed(2) : "—"}
          </span>
        </div>
        {nextGame ? (
          <Link
            href={analystRecordHref(nextGame.id)}
            className="card-tech card-hover group flex flex-col justify-center rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-dim)]/40 p-4 transition hover:border-[var(--accent)]/70 hover:bg-[var(--accent-dim)]/60"
          >
            <span className="text-xs font-medium uppercase tracking-wider text-[var(--accent)]">
              {nextGameIsToday ? "Today's game" : "Next game"}
            </span>
            <span className="mt-1 text-sm font-medium text-[var(--text)]">
              {formatDateMMDDYYYY(nextGame.date)} — {getOpponentLabel(nextGame)}
            </span>
            <span className="mt-1 text-xs text-[var(--text-muted)] group-hover:text-[var(--accent)]">
              {nextGameIsToday ? "Start recording →" : "Open in Record →"}
            </span>
          </Link>
        ) : (
          <Link
            href="/analyst/games"
            className="card-tech card-hover flex flex-col justify-center rounded-lg border border-dashed border-[var(--border)] p-4 text-center transition hover:border-[var(--accent)]/50 hover:bg-[var(--accent-dim)]/20"
          >
            <span className="text-sm font-medium text-[var(--text-muted)]">
              Next game
            </span>
            <span className="mt-1 text-xs text-[var(--accent)]">
              {games.length === 0
                ? "Add a game to start logging →"
                : "No upcoming games on the schedule — add or edit games →"}
            </span>
          </Link>
        )}
      </div>

      {/* Team batting (left) + pitching (right); stacked rows per side */}
      <div className="card-tech rounded-xl border p-4 sm:p-6">
        <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-[var(--text)]">
          Team stats
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-8 text-sm leading-relaxed [font-family:var(--font-mono)] lg:grid-cols-3 lg:items-start lg:gap-8 xl:gap-10">
          <div className="min-w-0 space-y-5 lg:border-r lg:border-[var(--border)] lg:pr-6 xl:pr-8">
            <div>
              <p className="font-display text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Offensive production
              </p>
              <StatRow>
                <StatPair label="AVG" value={teamStats ? formatAvgLike(teamStats.avg) : "—"} />
                <StatPair label="OBP" value={teamStats ? formatAvgLike(teamStats.obp) : "—"} />
                <StatPair label="SLG" value={teamStats ? formatAvgLike(teamStats.slg) : "—"} />
                <StatPair label="OPS" value={teamStats ? formatAvgLike(teamStats.ops) : "—"} />
              </StatRow>
            </div>
            <div>
              <p className="font-display text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Plate discipline
              </p>
              <StatRow>
                <StatPair label="K%" value={teamStats ? formatPctRate(teamStats.kPct) : "—"} />
                <StatPair label="BB%" value={teamStats ? formatPctRate(teamStats.bbPct) : "—"} />
                <StatPair label="P/PA" value={teamStats?.pPa != null ? formatPPa(teamStats.pPa) : "—"} />
              </StatRow>
            </div>
            <div>
              <p className="font-display text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Results
              </p>
              <StatRow>
                <StatPair
                  label="RISP"
                  value={teamStatsRisp != null ? formatAvgLike(teamStatsRisp.avg) : "—"}
                  note={
                    teamStatsRisp != null && teamStatsRisp.pa != null && teamStatsRisp.pa > 0
                      ? `${teamStatsRisp.h ?? 0} for ${teamStatsRisp.ab ?? 0}`
                      : undefined
                  }
                />
                <StatPair label="RBI" value={teamStats != null ? String(teamStats.rbi ?? 0) : "—"} />
                <StatPair label="2B" value={teamStats != null ? String(teamStats.double ?? 0) : "—"} />
                <StatPair label="HR" value={teamStats != null ? String(teamStats.hr ?? 0) : "—"} />
              </StatRow>
            </div>
          </div>

          <div className="min-w-0 space-y-5 lg:border-r lg:border-[var(--border)] lg:pr-6 xl:pr-8">
            <div>
              <p className="font-display text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Run prevention
              </p>
              <StatRow>
                <StatPair
                  label="ERA"
                  value={teamPitchingStats ? formatEraLike(teamPitchingStats.era, teamPitchingStats.ip > 0) : "—"}
                />
                <StatPair
                  label="WHIP"
                  value={teamPitchingStats ? formatEraLike(teamPitchingStats.whip, teamPitchingStats.ip > 0) : "—"}
                />
                <StatPair
                  label="FIP"
                  value={teamPitchingStats ? formatEraLike(teamPitchingStats.fip, teamPitchingStats.ip > 0) : "—"}
                />
                <StatPair
                  label="BAA"
                  value={
                    teamPitchingStats != null && teamPitchingStats.abAgainst >= 1
                      ? formatAvgLike(teamPitchingStats.h / teamPitchingStats.abAgainst)
                      : "—"
                  }
                />
              </StatRow>
            </div>
            <div>
              <p className="font-display text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Command
              </p>
              <StatRow>
                <StatPair label="K%" value={teamPitchingStats ? formatPctRate(teamPitchingStats.rates.kPct) : "—"} />
                <StatPair label="BB%" value={teamPitchingStats ? formatPctRate(teamPitchingStats.rates.bbPct) : "—"} />
                <StatPair
                  label="Strike%"
                  value={
                    teamPitchingStats?.rates.strikePct != null
                      ? formatPctRate(teamPitchingStats.rates.strikePct)
                      : "—"
                  }
                />
              </StatRow>
            </div>
            <div>
              <p className="font-display text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Efficiency
              </p>
              <StatRow>
                <StatPair
                  label="P/PA"
                  value={teamPitchingStats?.rates.pPa != null ? formatPPa(teamPitchingStats.rates.pPa) : "—"}
                />
                <StatPair
                  label="FPS%"
                  value={
                    teamPitchingStats?.rates.fpsPct != null
                      ? formatPctRate(teamPitchingStats.rates.fpsPct)
                      : "—"
                  }
                />
              </StatRow>
            </div>
          </div>

          <div className="min-w-0 space-y-5">
            <div>
              <p className="font-display text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Stolen bases
              </p>
              <StatRow>
                <StatPair label="SB" value={teamStats != null ? String(teamStats.sb ?? 0) : "—"} />
                <StatPair label="CS" value={teamStats != null ? String(teamStats.cs ?? 0) : "—"} />
                <StatPair label="SB%" value={teamStats?.sbPct != null ? formatPctRate(teamStats.sbPct) : "—"} />
              </StatRow>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <PlayersToWatchCard rows={watchRows} />
        <div className="min-w-0 w-full lg:max-w-none">
          <ScheduleCalendarGate games={games} />
        </div>
      </div>

      <Suspense
        fallback={
          <p id="insights" className="py-8 text-center text-sm text-[var(--text-muted)]">
            Loading insights…
          </p>
        }
      >
        <DashboardInsights />
      </Suspense>
    </div>
  );
}
