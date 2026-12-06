import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, CalendarPlus, Check, ClipboardList, PlayCircle } from "lucide-react";
import { analystGameReviewHref, analystLineupHref, analystRecordHref } from "@/lib/analystRoutes";
import { formatGameTime, formatShortGameDate } from "@/lib/format";
import {
  opponentLabel,
  SMALL_SAMPLE_GAMES,
  type ScoredGame,
  type SeasonSummary,
} from "@/lib/dashboard/seasonSummary";
import type { Game } from "@/lib/types";

const CARD = "card-tech rounded-xl border p-5";
const BUTTON_PRIMARY =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--bg-base)] transition hover:opacity-90";
const BUTTON_SECONDARY =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-4 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--accent)]";

function CardHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="section-label">{title}</h2>
      {action}
    </div>
  );
}

function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline">
      {children}
      <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden />
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Next game
// ---------------------------------------------------------------------------

export function NextGameCard({
  game,
  isToday,
  ourLineupCount,
}: {
  game: Game | null;
  isToday: boolean;
  ourLineupCount: number;
}) {
  if (!game) {
    return (
      <section className={`${CARD} flex flex-col justify-between gap-4`}>
        <div>
          <h2 className="section-label">Next game</h2>
          <p className="mt-3 text-lg font-semibold text-[var(--text)]">Nothing scheduled</p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">Add your next game to set a lineup and start recording.</p>
        </div>
        <div>
          <Link href="/analyst/games" className={BUTTON_PRIMARY}>
            <CalendarPlus className="h-4 w-4" strokeWidth={2} aria-hidden />
            Add a game
          </Link>
        </div>
      </section>
    );
  }

  const time = formatGameTime(game.game_time);
  const lineupSet = ourLineupCount > 0;
  return (
    <section className={`${CARD} flex flex-col justify-between gap-5 border-[var(--accent)]/40 bg-[var(--accent-dim)]/30`}>
      <div>
        <h2 className="section-label text-[var(--accent)]">{isToday ? "Today's game" : "Next game"}</h2>
        <p className="mt-2 font-display text-2xl font-semibold text-[var(--text)] sm:text-3xl">{opponentLabel(game)}</p>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          {formatShortGameDate(game.date)}
          {time ? ` · ${time}` : ""} · {game.our_side === "home" ? "Home" : "Away"}
        </p>
        <p className={`mt-3 inline-flex items-center gap-1.5 text-sm font-medium ${lineupSet ? "text-[var(--success)]" : "text-[var(--text-muted)]"}`}>
          {lineupSet ? <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden /> : null}
          {lineupSet ? `Lineup set (${ourLineupCount})` : "Lineup not set yet"}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href={analystRecordHref(game.id)} className={BUTTON_PRIMARY}>
          <PlayCircle className="h-4 w-4" strokeWidth={2} aria-hidden />
          Record
        </Link>
        <Link href={analystLineupHref(game.id)} className={BUTTON_SECONDARY}>
          <ClipboardList className="h-4 w-4" strokeWidth={2} aria-hidden />
          {lineupSet ? "Edit lineup" : "Set lineup"}
        </Link>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Season
// ---------------------------------------------------------------------------

function SeasonFigure({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) {
  const color = tone === "good" ? "text-[var(--success)]" : tone === "bad" ? "text-[var(--danger)]" : "text-[var(--text)]";
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">{label}</dt>
      <dd className={`mt-0.5 text-xl font-semibold tabular-nums ${color}`}>{value}</dd>
    </div>
  );
}

export function SeasonCard({ summary }: { summary: SeasonSummary }) {
  const { wins, losses, ties, decided } = summary;
  const record = decided > 0 ? (ties > 0 ? `${wins}–${losses}–${ties}` : `${wins}–${losses}`) : "—";
  const perGame = (v: number | null) => (v != null ? v.toFixed(1) : "—");
  const diff = summary.runDifferential;
  const expected = summary.expected;
  return (
    <section className={CARD}>
      <CardHeader title="Season" />
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <p className="font-display text-4xl font-semibold tabular-nums text-[var(--text)]">{record}</p>
        {expected ? (
          <p
            className="text-sm text-[var(--text-muted)]"
            title="Pythagorean record: the wins and losses your runs scored and allowed point to. A big gap from the actual record usually means close-game luck."
          >
            Expected{" "}
            <span className="font-mono font-semibold tabular-nums text-[var(--text)]">
              {expected.wins}–{expected.losses}
            </span>
          </p>
        ) : null}
      </div>
      <p className="mt-1 text-xs text-[var(--text-muted)]">
        {decided === 0 ? "No finished games yet" : `${decided} game${decided === 1 ? "" : "s"} played`}
        {decided > 0 && decided < SMALL_SAMPLE_GAMES ? " · small sample" : ""}
      </p>
      <dl className="mt-4 grid grid-cols-4 gap-3">
        <SeasonFigure label="Runs/G" value={perGame(summary.runsForPerGame)} />
        <SeasonFigure label="Allowed/G" value={perGame(summary.runsAgainstPerGame)} />
        <SeasonFigure
          label="Run diff"
          value={decided > 0 ? `${diff > 0 ? "+" : ""}${diff}` : "—"}
          tone={decided === 0 || diff === 0 ? undefined : diff > 0 ? "good" : "bad"}
        />
        <SeasonFigure
          label="Streak"
          value={summary.streak ? `${summary.streak.outcome}${summary.streak.length}` : "—"}
          tone={summary.streak?.outcome === "W" ? "good" : summary.streak?.outcome === "L" ? "bad" : undefined}
        />
      </dl>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Key team stats
// ---------------------------------------------------------------------------

export type StatTileData = { label: string; value: string; title?: string };

export function KeyStatsCard({ title, tiles, footer }: { title: string; tiles: StatTileData[]; footer?: ReactNode }) {
  return (
    <section className={CARD}>
      <CardHeader title={title} action={footer} />
      <dl className="grid grid-cols-3 gap-2 tabular-nums sm:grid-cols-6 lg:grid-cols-3 xl:grid-cols-6">
        {tiles.map((t) => (
          <div key={t.label} className="min-w-0 rounded-md border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 py-2" title={t.title}>
            <dt className="truncate text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">{t.label}</dt>
            <dd className="mt-0.5 font-mono text-lg font-semibold leading-tight text-[var(--accent)]">{t.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function FullStatsLink() {
  return <TextLink href="/analyst/stats">Full stats</TextLink>;
}

// ---------------------------------------------------------------------------
// Recent & upcoming games
// ---------------------------------------------------------------------------

const OUTCOME_STYLE: Record<ScoredGame["outcome"], string> = {
  W: "bg-[var(--success)]/15 text-[var(--success)]",
  L: "bg-[var(--danger)]/15 text-[var(--danger)]",
  T: "bg-[var(--bg-elevated)] text-[var(--text-muted)]",
};

function GameRow({ href, badge, title, meta }: { href: string; badge: ReactNode; title: string; meta: string }) {
  return (
    <li>
      <Link
        href={href}
        className="flex min-h-[48px] items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-[var(--bg-elevated)]"
      >
        {badge}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-[var(--text)]">{title}</span>
          <span className="block truncate text-xs text-[var(--text-muted)]">{meta}</span>
        </span>
        <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
      </Link>
    </li>
  );
}

export function GamesListCard({ upcoming, recent }: { upcoming: Game[]; recent: ScoredGame[] }) {
  return (
    <section className={CARD}>
      <CardHeader title="Recent & upcoming" action={<TextLink href="/analyst/games">All games</TextLink>} />
      {upcoming.length === 0 && recent.length === 0 ? (
        <p className="py-4 text-center text-sm text-[var(--text-muted)]">No games yet.</p>
      ) : (
        <div className="space-y-4">
          {upcoming.length > 0 ? (
            <div>
              <h3 className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">Upcoming</h3>
              <ul className="space-y-0.5">
                {upcoming.map((g) => {
                  const time = formatGameTime(g.game_time);
                  return (
                    <GameRow
                      key={g.id}
                      href={analystRecordHref(g.id)}
                      badge={
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--border)] text-[var(--text-muted)]">
                          <CalendarPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                        </span>
                      }
                      title={opponentLabel(g)}
                      meta={`${formatShortGameDate(g.date)}${time ? ` · ${time}` : ""}`}
                    />
                  );
                })}
              </ul>
            </div>
          ) : null}
          {recent.length > 0 ? (
            <div>
              <h3 className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">Recent results</h3>
              <ul className="space-y-0.5">
                {recent.map((r) => (
                  <GameRow
                    key={r.game.id}
                    href={analystGameReviewHref(r.game.id)}
                    badge={
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-sm font-bold ${OUTCOME_STYLE[r.outcome]}`}
                        aria-label={r.outcome === "W" ? "Win" : r.outcome === "L" ? "Loss" : "Tie"}
                      >
                        {r.outcome}
                      </span>
                    }
                    title={`${r.runsFor}–${r.runsAgainst} ${opponentLabel(r.game)}`}
                    meta={formatShortGameDate(r.game.date)}
                  />
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Getting started (no finished games yet)
// ---------------------------------------------------------------------------

export type SetupStep = { title: string; detail: string; done: boolean; href: string; action: string };

export function GetStartedCard({ steps }: { steps: SetupStep[] }) {
  const doneCount = steps.filter((s) => s.done).length;
  const next = steps.findIndex((s) => !s.done);
  return (
    <section className={CARD}>
      <CardHeader
        title="Get started"
        action={
          <span className="text-xs font-medium tabular-nums text-[var(--text-muted)]">
            {doneCount} of {steps.length} done
          </span>
        }
      />
      <p className="-mt-2 mb-4 text-sm text-[var(--text-muted)]">
        Stats, trends and insights appear here once your first game is recorded and finalized.
      </p>
      <ol className="space-y-2">
        {steps.map((step, i) => {
          const isNext = i === next;
          return (
            <li
              key={step.title}
              className={`flex flex-wrap items-center gap-3 rounded-lg border px-3 py-3 sm:flex-nowrap ${
                isNext ? "border-[var(--accent)]/50 bg-[var(--accent-dim)]/30" : "border-[var(--border)]"
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                  step.done
                    ? "bg-[var(--success)]/15 text-[var(--success)]"
                    : isNext
                      ? "bg-[var(--accent)] text-[var(--bg-base)]"
                      : "border border-[var(--border)] text-[var(--text-muted)]"
                }`}
                aria-hidden
              >
                {step.done ? <Check className="h-4 w-4" strokeWidth={3} /> : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-sm font-semibold ${step.done ? "text-[var(--text-muted)] line-through" : "text-[var(--text)]"}`}>
                  {step.title}
                  {step.done ? <span className="sr-only"> (done)</span> : null}
                </span>
                <span className="block text-xs text-[var(--text-muted)]">{step.detail}</span>
              </span>
              {!step.done ? (
                <Link href={step.href} className={isNext ? BUTTON_PRIMARY : BUTTON_SECONDARY}>
                  {step.action}
                </Link>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
