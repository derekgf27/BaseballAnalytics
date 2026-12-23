import { cache } from "react";
import { getActiveClub } from "@/lib/activeClub";
import {
  DEFAULT_LEAGUE_CONSTANTS,
  leagueConstantsFromRow,
  type LeagueConstants,
  type LeagueConstantsRow,
} from "@/lib/compute/leagueConstants";
import { getSupabase } from "./client";

const LEAGUE_CONSTANTS_COLUMNS =
  "club, season, league_ops, league_woba, woba_scale, w_bb, w_hbp, w_1b, w_2b, w_3b, w_hr, fip_constant, league_era, runs_per_pa, source";

/**
 * League numbers for the club picked in the sidebar: the given season, or its latest stored
 * season. No stored row (or the table not there yet) → the app's default numbers.
 */
export const getActiveLeagueConstants = cache(async (season?: number): Promise<LeagueConstants> => {
  const supabase = await getSupabase();
  if (!supabase) return DEFAULT_LEAGUE_CONSTANTS;
  const club = await getActiveClub();
  let q = supabase.from("league_constants").select(LEAGUE_CONSTANTS_COLUMNS).eq("club", club);
  if (season != null) q = q.eq("season", season);
  const { data, error } = await q.order("season", { ascending: false }).limit(1);
  if (error || !data?.length) return DEFAULT_LEAGUE_CONSTANTS;
  return leagueConstantsFromRow(data[0] as LeagueConstantsRow);
});
