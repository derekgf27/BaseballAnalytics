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
  leagueWoba: null,
  wobaScale: null,
  runsPerPa: null,
  leagueEra: null,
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
