/**
 * The league's run environment: what OPS+, wOBA and FIP are measured against.
 *
 * Each club can store its own numbers per season (`league_constants` table). The Leones'
 * numbers come from Puerto Rico Winter League totals; a club with no stored row uses these
 * defaults, which are the numbers the app has always used (so the Mets' stats do not change).
 */
export interface LeagueConstants {
  /** League OPS: OPS+ = 100 × player OPS ÷ league OPS. */
  leagueOps: number;
  /** wOBA linear weights per event. */
  wobaWeights: {
    bb: number;
    hbp: number;
    single: number;
    double: number;
    triple: number;
    hr: number;
  };
  /** Added to the FIP formula so league FIP lines up with league ERA. */
  fipConstant: number;
  /** League wOBA, wOBA scale and runs per PA (for wRC+ and run values); null when unknown. */
  leagueWoba: number | null;
  wobaScale: number | null;
  runsPerPa: number | null;
  leagueEra: number | null;
  /** Where the numbers came from; null for the built-in defaults. */
  source: string | null;
}

export const DEFAULT_LEAGUE_CONSTANTS: LeagueConstants = {
  leagueOps: 0.73,
  wobaWeights: { bb: 0.69, hbp: 0.72, single: 0.89, double: 1.27, triple: 1.62, hr: 2.1 },
  fipConstant: 3.1,
  // MLB 2010, the run environment the default weights come from (FanGraphs guts table).
  leagueWoba: 0.321,
  wobaScale: 1.251,
  runsPerPa: 0.115,
  leagueEra: 4.08,
  source: null,
};

/** A `league_constants` row as PostgREST returns it (numeric columns may arrive as strings). */
export interface LeagueConstantsRow {
  club: string;
  season: number;
  league_ops: number | string;
  league_woba: number | string | null;
  woba_scale: number | string | null;
  w_bb: number | string;
  w_hbp: number | string;
  w_1b: number | string;
  w_2b: number | string;
  w_3b: number | string;
  w_hr: number | string;
  fip_constant: number | string;
  league_era: number | string | null;
  runs_per_pa: number | string | null;
  source: string | null;
}

function num(v: number | string | null | undefined): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Stored row → constants; any missing or invalid required value falls back to the default. */
export function leagueConstantsFromRow(row: LeagueConstantsRow | null | undefined): LeagueConstants {
  if (!row) return DEFAULT_LEAGUE_CONSTANTS;
  const d = DEFAULT_LEAGUE_CONSTANTS;
  const pos = (v: number | string | null | undefined, fallback: number) => {
    const n = num(v);
    return n != null && n > 0 ? n : fallback;
  };
  return {
    leagueOps: pos(row.league_ops, d.leagueOps),
    wobaWeights: {
      bb: pos(row.w_bb, d.wobaWeights.bb),
      hbp: pos(row.w_hbp, d.wobaWeights.hbp),
      single: pos(row.w_1b, d.wobaWeights.single),
      double: pos(row.w_2b, d.wobaWeights.double),
      triple: pos(row.w_3b, d.wobaWeights.triple),
      hr: pos(row.w_hr, d.wobaWeights.hr),
    },
    fipConstant: pos(row.fip_constant, d.fipConstant),
    leagueWoba: num(row.league_woba),
    wobaScale: num(row.woba_scale),
    runsPerPa: num(row.runs_per_pa),
    leagueEra: num(row.league_era),
    source: row.source?.trim() || null,
  };
}

/** Season batting totals for one team (or a whole league), as the MLB Stats API reports them. */
export interface LeagueBattingTotals {
  plateAppearances: number;
  atBats: number;
  hits: number;
  doubles: number;
  triples: number;
  homeRuns: number;
  baseOnBalls: number;
  intentionalWalks: number;
  hitByPitch: number;
  sacFlies: number;
  runs: number;
}

/** Season pitching totals for one team (or a whole league). */
export interface LeaguePitchingTotals {
  outs: number;
  earnedRuns: number;
  homeRuns: number;
  baseOnBalls: number;
  hitBatsmen: number;
  strikeOuts: number;
}

/**
 * Runs each event is worth compared with an out (MLB 2023 linear weights ÷ wOBA scale, FanGraphs).
 * The relative values hold well across run environments; the league's own scale is set below.
 */
const RUN_VALUE_OVER_OUT = { bb: 0.578, hbp: 0.603, single: 0.733, double: 1.033, triple: 1.303, hr: 1.664 };

const round = (v: number, places: number) => Math.round(v * 10 ** places) / 10 ** places;

/**
 * A league's constants from its season totals (all teams added together):
 * - league OPS = OBP + SLG;
 * - wOBA weights = run values × wOBA scale, the scale chosen so league wOBA equals league OBP
 *   (FanGraphs' method; intentional walks left out of both);
 * - FIP constant = league ERA − (13 HR + 3 (BB + HBP) − 2 K) ÷ IP, so league FIP equals league ERA.
 */
export function leagueConstantsFromTotals(
  bat: LeagueBattingTotals,
  pit: LeaguePitchingTotals,
  source: string
): LeagueConstants {
  const singles = bat.hits - bat.doubles - bat.triples - bat.homeRuns;
  const ubb = bat.baseOnBalls - bat.intentionalWalks;
  const obpDen = bat.atBats + bat.baseOnBalls + bat.hitByPitch + bat.sacFlies;
  const obp = obpDen > 0 ? (bat.hits + bat.baseOnBalls + bat.hitByPitch) / obpDen : 0;
  const tb = singles + 2 * bat.doubles + 3 * bat.triples + 4 * bat.homeRuns;
  const slg = bat.atBats > 0 ? tb / bat.atBats : 0;

  const wobaDen = bat.atBats + ubb + bat.hitByPitch + bat.sacFlies;
  const wobaObp = wobaDen > 0 ? (bat.hits + ubb + bat.hitByPitch) / wobaDen : 0;
  const rv = RUN_VALUE_OVER_OUT;
  const raw =
    wobaDen > 0
      ? (rv.bb * ubb +
          rv.hbp * bat.hitByPitch +
          rv.single * singles +
          rv.double * bat.doubles +
          rv.triple * bat.triples +
          rv.hr * bat.homeRuns) /
        wobaDen
      : 0;
  const scale = raw > 0 ? wobaObp / raw : 1;

  const ip = pit.outs / 3;
  const era = ip > 0 ? (9 * pit.earnedRuns) / ip : 0;
  const fipCore = ip > 0 ? (13 * pit.homeRuns + 3 * (pit.baseOnBalls + pit.hitBatsmen) - 2 * pit.strikeOuts) / ip : 0;

  return {
    leagueOps: round(obp + slg, 3),
    wobaWeights: {
      bb: round(rv.bb * scale, 3),
      hbp: round(rv.hbp * scale, 3),
      single: round(rv.single * scale, 3),
      double: round(rv.double * scale, 3),
      triple: round(rv.triple * scale, 3),
      hr: round(rv.hr * scale, 3),
    },
    fipConstant: round(era - fipCore, 2),
    leagueWoba: round(wobaObp, 3),
    wobaScale: round(scale, 3),
    runsPerPa: bat.plateAppearances > 0 ? round(bat.runs / bat.plateAppearances, 4) : null,
    leagueEra: round(era, 2),
    source,
  };
}

/** Constants → a `league_constants` row to store. */
export function leagueConstantsToRow(club: string, season: number, c: LeagueConstants): LeagueConstantsRow {
  return {
    club,
    season,
    league_ops: c.leagueOps,
    league_woba: c.leagueWoba,
    woba_scale: c.wobaScale,
    w_bb: c.wobaWeights.bb,
    w_hbp: c.wobaWeights.hbp,
    w_1b: c.wobaWeights.single,
    w_2b: c.wobaWeights.double,
    w_3b: c.wobaWeights.triple,
    w_hr: c.wobaWeights.hr,
    fip_constant: c.fipConstant,
    league_era: c.leagueEra,
    runs_per_pa: c.runsPerPa,
    source: c.source,
  };
}

/** wRC+: runs created per PA against league average (100 = average). Null without league numbers. */
export function wrcPlusFromWoba(woba: number, pa: number, league: LeagueConstants): number | undefined {
  const { leagueWoba, wobaScale, runsPerPa } = league;
  if (pa <= 0 || leagueWoba == null || wobaScale == null || wobaScale <= 0 || runsPerPa == null || runsPerPa <= 0) {
    return undefined;
  }
  return Math.round((100 * ((woba - leagueWoba) / wobaScale + runsPerPa)) / runsPerPa);
}

/** FIP-: FIP against league ERA (100 = average, lower is better). */
export function fipMinusFromFip(fip: number, ip: number, league: LeagueConstants): number | undefined {
  if (ip <= 0 || league.leagueEra == null || league.leagueEra <= 0) return undefined;
  return Math.round((100 * fip) / league.leagueEra);
}
