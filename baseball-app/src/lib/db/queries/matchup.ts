import { gamesReferencedByPas } from "@/lib/opponentUtils";
import { isDemoId } from "../mockData";
import type { ClubBattingMatchupPayload, ClubPitchingMatchupPayload } from "@/lib/types";
import { fetchAllRowsByIds } from "./paginate";
import { getPlateAppearancesByBatters, getPlateAppearancesByPitchers } from "./plateAppearances";
import { getSupabase } from "./client";
import { getBaserunningTotalsForPlayerIds } from "./baserunning";
import { getGamesByIds } from "./games";
import { getPitchEventsForPaIds } from "./pitchEvents";

export async function getClubBattingMatchupPayload(playerIds: string[]): Promise<ClubBattingMatchupPayload> {
  const supabase = await getSupabase();
  const empty: ClubBattingMatchupPayload = {
    pas: [],
    games: [],
    baserunningByPlayerId: {},
    startedGameIdsByPlayer: {},
    pitchEvents: [],
  };
  if (!supabase || playerIds.length === 0) return empty;

  const cleanIds = playerIds.filter((id) => !isDemoId(id));
  if (cleanIds.length === 0) return empty;

  const [pas, brTotals, lineupRows] = await Promise.all([
    getPlateAppearancesByBatters(cleanIds),
    getBaserunningTotalsForPlayerIds(playerIds),
    fetchAllRowsByIds<{ game_id: string; player_id: string }>(
      cleanIds,
      (chunk) => supabase.from("game_lineups").select("game_id, player_id").in("player_id", chunk).order("id"),
      { label: "batting matchup lineups" }
    ),
  ]);

  const gameIds = [...new Set(pas.map((p) => p.game_id).filter(Boolean))] as string[];
  const paIds = pas.map((p) => p.id).filter(Boolean) as string[];
  const [games, pitchEvents] = await Promise.all([
    getGamesByIds(gameIds),
    paIds.length > 0 ? getPitchEventsForPaIds(paIds) : Promise.resolve([]),
  ]);

  const startedByPlayer = new Map<string, Set<string>>();
  for (const r of lineupRows) {
    const set = startedByPlayer.get(r.player_id) ?? new Set<string>();
    set.add(r.game_id);
    startedByPlayer.set(r.player_id, set);
  }
  const startedGameIdsByPlayer: Record<string, string[]> = {};
  for (const [pid, set] of startedByPlayer) {
    startedGameIdsByPlayer[pid] = [...set];
  }

  const gamesInSample = gamesReferencedByPas(pas, games);

  return {
    pas,
    games: gamesInSample,
    baserunningByPlayerId: brTotals,
    startedGameIdsByPlayer,
    pitchEvents,
  };
}

export async function getClubPitchingMatchupPayload(pitcherIds: string[]): Promise<ClubPitchingMatchupPayload> {
  const supabase = await getSupabase();
  const empty: ClubPitchingMatchupPayload = {
    pas: [],
    games: [],
    starterGameIdsByPlayer: {},
    batterBatsById: {},
    pitchEvents: [],
  };
  if (!supabase || pitcherIds.length === 0) return empty;

  const clean = pitcherIds.filter((id) => !isDemoId(id));
  if (clean.length === 0) return empty;

  const starterQuery = (column: "starting_pitcher_home_id" | "starting_pitcher_away_id") =>
    fetchAllRowsByIds<Record<string, string | null>>(
      clean,
      (chunk) => supabase.from("games").select(`id, ${column}`).in(column, chunk).order("id"),
      { label: `pitching matchup ${column}` }
    );
  const [pasRaw, homeStarterRows, awayStarterRows] = await Promise.all([
    getPlateAppearancesByPitchers(clean),
    starterQuery("starting_pitcher_home_id"),
    starterQuery("starting_pitcher_away_id"),
  ]);

  const pas = pasRaw.filter((p) => p.pitcher_id && !isDemoId(p.pitcher_id));
  const gameIds = [...new Set(pas.map((p) => p.game_id).filter(Boolean))] as string[];
  const batterIds = new Set<string>();
  for (const pa of pas) {
    if (pa.batter_id && !isDemoId(pa.batter_id)) batterIds.add(pa.batter_id);
  }
  const paIds = pas.map((p) => p.id).filter(Boolean) as string[];
  const [games, batterRows, pitchEvents] = await Promise.all([
    getGamesByIds(gameIds),
    fetchAllRowsByIds<{ id: string; bats: string | null }>(
      [...batterIds],
      (chunk) => supabase.from("players").select("id, bats").in("id", chunk).order("id"),
      { label: "pitching matchup batter bats" }
    ),
    paIds.length > 0 ? getPitchEventsForPaIds(paIds) : Promise.resolve([]),
  ]);

  const starterGames = new Map<string, Set<string>>();
  for (const id of clean) starterGames.set(id, new Set<string>());
  for (const r of homeStarterRows) {
    if (r.starting_pitcher_home_id) starterGames.get(r.starting_pitcher_home_id)?.add(r.id as string);
  }
  for (const r of awayStarterRows) {
    if (r.starting_pitcher_away_id) starterGames.get(r.starting_pitcher_away_id)?.add(r.id as string);
  }
  const starterGameIdsByPlayer: Record<string, string[]> = {};
  for (const [pid, set] of starterGames) {
    starterGameIdsByPlayer[pid] = [...set];
  }

  const batterBatsById: Record<string, string | null> = {};
  for (const r of batterRows) batterBatsById[r.id] = r.bats;

  const gamesInSample = gamesReferencedByPas(pas, games);

  return { pas, games: gamesInSample, starterGameIdsByPlayer, batterBatsById, pitchEvents };
}

