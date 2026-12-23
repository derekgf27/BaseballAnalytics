/**
 * Puts finished stat lines on a league's scale.
 *
 * OPS+, wOBA and wRC+ (batting) and FIP and FIP- (pitching) are the only numbers that depend on
 * the league; everything else comes straight from the plate appearances. Rather than pass the
 * league through every split builder, a computed result (one line, a player with splits, a whole
 * sheet) is walked once and those numbers are worked out again from each line's own counts.
 * With the default constants nothing changes.
 */
import { REGULATION_INNINGS } from "@/lib/leagueConfig";
import type { BattingStats, PitchingStats } from "@/lib/types";
import { fipMinusFromFip, wrcPlusFromWoba, type LeagueConstants } from "./leagueConstants";

type Obj = Record<string, unknown>;

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function isBattingLine(o: Obj): boolean {
  return isNum(o.opsPlus) && isNum(o.woba) && isNum(o.ops) && isNum(o.pa) && isNum(o.ab);
}

function isPitchingLine(o: Obj): boolean {
  return isNum(o.fip) && isNum(o.ip) && isNum(o.hr) && isNum(o.so) && isNum(o.bb) && typeof o.rates === "object";
}

/** Recomputes OPS+, wOBA and wRC+ from the line's counts (needs PA, AB, H, 2B, 3B, HR, BB, HBP). */
export function applyLeagueToBattingLine(s: BattingStats, league: LeagueConstants): void {
  if (s.pa == null || s.ab == null || s.h == null) return;
  const w = league.wobaWeights;
  const bb = s.bb ?? 0;
  const hbp = s.hbp ?? 0;
  const sf = s.sf ?? 0;
  const double = s.double ?? 0;
  const triple = s.triple ?? 0;
  const hr = s.hr ?? 0;
  const single = Math.max(0, s.h - double - triple - hr);
  s.opsPlus = league.leagueOps > 0 ? Math.round((100 * s.ops) / league.leagueOps) : 100;
  const den = s.ab + bb + hbp + sf;
  s.woba =
    den >= 1
      ? (w.bb * bb + w.hbp * hbp + w.single * single + w.double * double + w.triple * triple + w.hr * hr) / den
      : 0;
  const wrc = wrcPlusFromWoba(s.woba, den, league);
  if (wrc === undefined) delete s.wrcPlus;
  else s.wrcPlus = wrc;
}

/** Recomputes FIP and FIP- from the line's HR, BB, HBP, SO and IP. */
export function applyLeagueToPitchingLine(s: PitchingStats, league: LeagueConstants): void {
  if (s.ip <= 0) return;
  const raw = (13 * s.hr + 3 * (s.bb + (s.hbp ?? 0)) - 2 * s.so) / s.ip + league.fipConstant;
  s.fip = raw * (REGULATION_INNINGS / 9);
  const minus = fipMinusFromFip(s.fip, s.ip, league);
  if (minus === undefined) delete s.fipMinus;
  else s.fipMinus = minus;
}

function walk(v: unknown, league: LeagueConstants, depth: number, seen: Set<object>): void {
  if (depth > 8 || v == null || typeof v !== "object" || seen.has(v)) return;
  seen.add(v);
  if (Array.isArray(v)) {
    for (const item of v) walk(item, league, depth + 1, seen);
    return;
  }
  if (v instanceof Map) {
    for (const item of v.values()) walk(item, league, depth + 1, seen);
    return;
  }
  const o = v as Obj;
  if (isBattingLine(o)) applyLeagueToBattingLine(o as unknown as BattingStats, league);
  if (isPitchingLine(o)) applyLeagueToPitchingLine(o as unknown as PitchingStats, league);
  for (const key of Object.keys(o)) {
    const child = o[key];
    if (child != null && typeof child === "object") walk(child, league, depth + 1, seen);
  }
}

/**
 * Rescales every batting and pitching line inside `value` (in place) to the league, and returns
 * `value`. Safe on anything: objects that are not stat lines are left alone.
 */
export function applyLeague<T>(value: T, league: LeagueConstants): T {
  walk(value, league, 0, new Set());
  return value;
}
