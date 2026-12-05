/**
 * "Today" for the club, in the club's time zone.
 *
 * Game dates are stored as plain `YYYY-MM-DD` (no time zone). Comparing them to the
 * server's clock (UTC on Vercel) or `toISOString()` flips "today" to tomorrow every
 * evening in US time zones — tonight's game would count as past. These helpers use one
 * fixed zone, so server render and browser hydration always agree.
 *
 * Override with `NEXT_PUBLIC_TEAM_TIMEZONE` (IANA name, e.g. `America/Chicago`).
 */

const DEFAULT_TEAM_TIME_ZONE = "America/New_York";

function resolveTimeZone(): string {
  const raw = process.env.NEXT_PUBLIC_TEAM_TIMEZONE?.trim();
  if (!raw) return DEFAULT_TEAM_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: raw });
    return raw;
  } catch {
    return DEFAULT_TEAM_TIME_ZONE;
  }
}

export const TEAM_TIME_ZONE = resolveTimeZone();

/** `en-CA` formats as `YYYY-MM-DD`. */
const isoDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TEAM_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's date (`YYYY-MM-DD`) in the team's time zone. */
export function teamTodayIsoDate(now: Date = new Date()): string {
  return isoDateFormatter.format(now);
}

/** Add (or subtract) whole days to a `YYYY-MM-DD` date. */
export function shiftIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** Year and 0-based month of today in the team's time zone (calendar default view). */
export function teamTodayYearMonth(now: Date = new Date()): { year: number; month: number } {
  const [y, m] = teamTodayIsoDate(now).split("-").map(Number);
  return { year: y, month: m - 1 };
}
