import type { HitDirection } from "@/lib/types";

/** Results treated as hits on spray charts. */
export const SPRAY_CHART_HIT_RESULTS = new Set([
  "single",
  "double",
  "triple",
  "hr",
]);

/** Results treated as outs for spray charts (balls in play with direction recorded). */
export const SPRAY_CHART_OUT_RESULTS = new Set([
  "out",
  "foul_out",
  "so",
  "so_looking",
  "gidp",
  "sac",
  "sac_fly",
  "sac_bunt",
  "fielders_choice",
]);

export type SprayResultFilterKey = "hits" | "outs" | "both";

/** Parse URL/query param for spray filters (Charts, Compare, etc.). */
export function parseSprayResultFilterKey(raw: string | null | undefined): SprayResultFilterKey {
  if (raw === "hits" || raw === "outs" || raw === "both") return raw;
  return "both";
}

export function isValidSprayHitDirection(d: string | null | undefined): d is HitDirection {
  return d === "pulled" || d === "up_the_middle" || d === "opposite_field";
}

/** Row is eligible for spray (hit or tracked out) before Hits/Outs/Both filter. */
export function isSprayChartBipResult(result: string): boolean {
  return SPRAY_CHART_HIT_RESULTS.has(result) || SPRAY_CHART_OUT_RESULTS.has(result);
}

export function sprayResultMatchesFilter(result: string, filter: SprayResultFilterKey): boolean {
  const isHit = SPRAY_CHART_HIT_RESULTS.has(result);
  const isOut = SPRAY_CHART_OUT_RESULTS.has(result);
  if (filter === "hits") return isHit;
  if (filter === "outs") return isOut;
  return isHit || isOut;
}

/** One ball in play for a spray chart; `x` / `y` are MLB chart coordinates when known (imported games). */
export type SprayPoint = {
  hit_direction: HitDirection;
  result: string;
  x?: number | null;
  y?: number | null;
  batted_ball_type?: string | null;
};

function coord(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Location fields of a PA row (numeric columns may arrive as strings). */
export function sprayLocationFromRow(row: object): { x: number | null; y: number | null; batted_ball_type: string | null } {
  const r = row as { hit_coord_x?: unknown; hit_coord_y?: unknown; batted_ball_type?: unknown };
  const x = coord(r.hit_coord_x);
  const y = coord(r.hit_coord_y);
  return {
    x: x != null && y != null ? x : null,
    y: x != null && y != null ? y : null,
    batted_ball_type: typeof r.batted_ball_type === "string" && r.batted_ball_type ? r.batted_ball_type : null,
  };
}

/** True when the row has a batted-ball location to plot. */
export function hasSprayLocation<T extends { x?: number | null; y?: number | null }>(
  p: T
): p is T & { x: number; y: number } {
  return typeof p.x === "number" && typeof p.y === "number";
}
