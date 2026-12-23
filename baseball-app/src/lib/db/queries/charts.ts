import { isSprayChartBipResult, sprayLocationFromRow } from "@/lib/sprayChartFilters";
import { isClubRosterPlayer, isPitcherPlayer } from "@/lib/opponentUtils";
import type { PlateAppearance } from "@/lib/types";
import { getSupabase } from "./client";
import { fetchAllRows, fetchAllRowsByIds } from "./paginate";
import { getPlayers } from "./players";

/** Our hitters: club roster, pitchers excluded. Every team batting chart uses this list so totals agree. */
async function getClubBatterIds(): Promise<Set<string>> {
  const roster = await getPlayers();
  return new Set(roster.filter((p) => isClubRosterPlayer(p) && !isPitcherPlayer(p)).map((p) => p.id));
}

export async function getSprayChartRowsForGames(gameIds: string[]): Promise<
  {
    game_id: string;
    batter_id: string;
    pitcher_id: string | null;
    hit_direction: string;
    result: string;
    pitcher_hand: "L" | "R" | null;
    inning_half: string | null;
    x: number | null;
    y: number | null;
    batted_ball_type: string | null;
  }[]
> {
  const supabase = await getSupabase();
  if (!supabase || gameIds.length === 0) return [];
  const clean = gameIds;
  if (clean.length === 0) return [];
  const rows = await fetchAllRowsByIds<{
    game_id: string;
    batter_id: string;
    pitcher_id: string | null;
    hit_direction: string | null;
    result: string;
    pitcher_hand: string | null;
    inning_half: string | null;
  }>(
    clean,
    (chunk) =>
      supabase
        .from("plate_appearances")
        .select("game_id, batter_id, pitcher_id, hit_direction, result, pitcher_hand, inning_half, hit_coord_x, hit_coord_y, batted_ball_type")
        .in("game_id", chunk)
        .order("id"),
    { label: "getSprayChartRowsForGames" }
  );
  return rows
    .filter(
      (r) =>
        r.hit_direction != null &&
        r.hit_direction !== "" &&
        r.batter_id
    )
    .map((r) => ({
      game_id: r.game_id,
      batter_id: r.batter_id,
      pitcher_id: r.pitcher_id || null,
      hit_direction: r.hit_direction!,
    ...sprayLocationFromRow(r),
      result: r.result,
      pitcher_hand: r.pitcher_hand === "L" || r.pitcher_hand === "R" ? r.pitcher_hand : null,
      inning_half: r.inning_half,
    }));
}

/** Base-hit PAs with hit_direction when a club pitcher is on the mound — team pitching spray (vs LHB / vs RHB). */

export async function getTeamPlateAppearancesForPitchingSpray(): Promise<
  { game_id: string; batter_id: string; hit_direction: string; result: string; pitcher_hand: "L" | "R" | null; inning: number | null; base_state: string | null; x: number | null; y: number | null; batted_ball_type: string | null }[]
> {
  const supabase = await getSupabase();
  if (!supabase) return [];
  const roster = await getPlayers();
  const clubPitcherIds = new Set(
    roster.filter((p) => isClubRosterPlayer(p) && isPitcherPlayer(p)).map((p) => p.id)
  );
  if (clubPitcherIds.size === 0) return [];
  const rows = await fetchAllRows<{
    game_id: string;
    batter_id: string;
    pitcher_id: string | null;
    hit_direction: string | null;
    result: string;
    pitcher_hand: string | null;
    inning: number | null;
    base_state: string | null;
  }>(
    () => supabase.from("plate_appearances").select("game_id, batter_id, pitcher_id, hit_direction, result, pitcher_hand, inning, base_state, hit_coord_x, hit_coord_y, batted_ball_type").order("id"),
    { label: "getTeamPlateAppearancesForPitchingSpray" }
  );
  return rows
    .filter(
      (r) =>
        r.pitcher_id &&
        clubPitcherIds.has(r.pitcher_id) &&
        isSprayChartBipResult(r.result) &&
        r.hit_direction != null &&
        r.hit_direction !== "" &&
        r.batter_id
    )
    .map((r) => ({
      game_id: r.game_id,
      batter_id: r.batter_id,
      hit_direction: r.hit_direction!,
    ...sprayLocationFromRow(r),
      result: r.result,
      pitcher_hand: r.pitcher_hand === "L" || r.pitcher_hand === "R" ? r.pitcher_hand : null,
      inning: typeof r.inning === "number" ? r.inning : null,
      base_state: r.base_state ?? null,
    }));
}

/** Club hitters' PAs with hit_direction for team spray chart (hits and BIP outs). Opposing hitters are excluded.
 *  Includes batter_id and pitcher_hand for RHB/LHB split (switch hitters inferred: vs LHP → R, vs RHP → L).
 */

export async function getTeamPlateAppearancesForSpray(): Promise<
  { game_id: string; batter_id: string; hit_direction: string; result: string; pitcher_hand: "L" | "R" | null; inning: number | null; base_state: string | null; x: number | null; y: number | null; batted_ball_type: string | null }[]
> {
  const supabase = await getSupabase();
  if (!supabase) return [];
  const clubBatterIds = await getClubBatterIds();
  if (clubBatterIds.size === 0) return [];
  const rows = await fetchAllRowsByIds<{
    game_id: string;
    batter_id: string;
    hit_direction: string | null;
    result: string;
    pitcher_hand: string | null;
    inning: number | null;
    base_state: string | null;
  }>(
    [...clubBatterIds],
    (chunk) =>
      supabase
        .from("plate_appearances")
        .select("game_id, batter_id, hit_direction, result, pitcher_hand, inning, base_state, hit_coord_x, hit_coord_y, batted_ball_type")
        .in("batter_id", chunk)
        .order("id"),
    { label: "getTeamPlateAppearancesForSpray" }
  );
  return rows.filter(
    (r) =>
      isSprayChartBipResult(r.result) &&
      r.hit_direction != null &&
      r.hit_direction !== "" &&
      r.batter_id
  ).map((r) => ({
    ...r,
    hit_direction: r.hit_direction!,
    ...sprayLocationFromRow(r),
    pitcher_hand: r.pitcher_hand === "L" || r.pitcher_hand === "R" ? r.pitcher_hand : null,
    inning: typeof r.inning === "number" ? r.inning : null,
    base_state: r.base_state ?? null,
  })) as { game_id: string; batter_id: string; hit_direction: string; result: string; pitcher_hand: "L" | "R" | null; inning: number | null; base_state: string | null; x: number | null; y: number | null; batted_ball_type: string | null }[];
}

/** Team batting PAs for objective charts (discipline/contact/situational/player compare). */

export async function getTeamPlateAppearancesForCharts(): Promise<
  {
    game_id: string;
    batter_id: string;
    result: PlateAppearance["result"];
    inning: number | null;
    base_state: string | null;
    pitcher_hand: "L" | "R" | null;
    batted_ball_type: PlateAppearance["batted_ball_type"] | null;
    pitches_seen: number | null;
    strikes_thrown: number | null;
    first_pitch_strike: boolean | null;
  }[]
> {
  const supabase = await getSupabase();
  if (!supabase) return [];
  const clubBatterIds = await getClubBatterIds();
  if (clubBatterIds.size === 0) return [];
  const rows = await fetchAllRowsByIds<{
    game_id: string;
    batter_id: string;
    result: PlateAppearance["result"];
    inning: number | null;
    base_state: string | null;
    pitcher_hand: string | null;
    batted_ball_type: PlateAppearance["batted_ball_type"] | null;
    pitches_seen: number | null;
    strikes_thrown: number | null;
    first_pitch_strike: boolean | null;
  }>(
    [...clubBatterIds],
    (chunk) =>
      supabase
        .from("plate_appearances")
        .select(
          "game_id, batter_id, result, inning, base_state, pitcher_hand, batted_ball_type, pitches_seen, strikes_thrown, first_pitch_strike"
        )
        .in("batter_id", chunk)
        .order("id"),
    { label: "getTeamPlateAppearancesForCharts" }
  );
  return rows
    .filter((r) => clubBatterIds.has(r.batter_id))
    .map((r) => ({
      ...r,
      batted_ball_type: r.batted_ball_type ?? null,
      pitcher_hand: r.pitcher_hand === "L" || r.pitcher_hand === "R" ? r.pitcher_hand : null,
    }));
}

/** Parallel bundle for analyst charts page (spray + pitching spray + snapshot PAs). */

export async function getChartsPagePlateData() {
  const [sprayData, pitchingSprayData, chartPas] = await Promise.all([
    getTeamPlateAppearancesForSpray(),
    getTeamPlateAppearancesForPitchingSpray(),
    getTeamPlateAppearancesForCharts(),
  ]);
  return { sprayData, pitchingSprayData, chartPas };
}

