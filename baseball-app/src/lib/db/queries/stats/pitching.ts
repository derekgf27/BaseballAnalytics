import { applyLeague } from "@/lib/compute/applyLeague";
import { getActiveLeagueConstants } from "../leagueConstants";
import { groupPitchEventsByPaId } from "@/lib/compute/contactProfileFromPas";
import {

  buildPitchingRunnerSituationsForPitcher,
  buildPitchingStatsByFinalCountForSplits,
  inheritedRunnersBequeathedTeamTotal,
  inheritedRunnersScoredInPasList,
  pitchingStatsFromPAs,
  platoonPitchingPasSplits,
} from "@/lib/compute/pitchingStats";
import { buildPitchingStatsForVenue, gameOurSideByIdFromGames } from "@/lib/compute/gameVenueSplits";
import { isGameFinalized } from "@/lib/gameRecord";
import type { Bats, Game, PitchingRateLine, PitchingStats, PitchingStatsWithSplits, PitchingRunnerSituationSplit, PlateAppearance } from "@/lib/types";
import { GAME_COLUMNS } from "../columns";
import { getSupabase, fetchFieldingErrorCountsForPlayers } from "../client";
import { getPitchEventsForPaIds } from "../pitchEvents";
import {
  getPlateAppearancesByGame,
  getPlateAppearancesByPitcher,
  getPlateAppearancesByPitchers,
  getPlateAppearancesForGames,
} from "../plateAppearances";
import { fetchAllRows, fetchAllRowsByIds } from "../paginate";
import type { PitcherOfficialTotals } from "../types";

type Supabase = NonNullable<Awaited<ReturnType<typeof getSupabase>>>;

/** Batter handedness for platoon splits. */
async function fetchBatterBats(supabase: Supabase, batterIds: Iterable<string>): Promise<Map<string, Bats | null>> {
  const rows = await fetchAllRowsByIds<{ id: string; bats: string | null }>(
    [...batterIds],
    (chunk) => supabase.from("players").select("id, bats").in("id", chunk).order("id"),
    { label: "fetchBatterBats" }
  );
  return new Map(rows.map((r) => [r.id, (r.bats as Bats | null) ?? null]));
}

/** Finalized games where `column` (W / L / SV pitcher) is one of `pitcherIds`. */
async function fetchFinalizedDecisionGames(
  supabase: Supabase,
  column: "save_pitcher_id" | "winning_pitcher_id" | "losing_pitcher_id",
  pitcherIds: string[]
): Promise<{ id: string; pitcher_id: string | null }[]> {
  const rows = await fetchAllRowsByIds<Record<string, string | null>>(
    pitcherIds,
    (chunk) =>
      supabase
        .from("games")
        .select(`id, ${column}`)
        .in(column, chunk)
        .not("final_score_home", "is", null)
        .not("final_score_away", "is", null)
        .order("id"),
    { label: `fetchFinalizedDecisionGames(${column})` }
  );
  return rows.map((r) => ({ id: r.id as string, pitcher_id: r[column] ?? null }));
}

/** Count decisions per pitcher, optionally skipping one game. */
function countDecisions(
  rows: { id: string; pitcher_id: string | null }[],
  pitcherIds: string[],
  excludeGid: string | null
): Map<string, number> {
  const out = new Map<string, number>(pitcherIds.map((id) => [id, 0]));
  for (const r of rows) {
    if (excludeGid && r.id === excludeGid) continue;
    if (!r.pitcher_id) continue;
    out.set(r.pitcher_id, (out.get(r.pitcher_id) ?? 0) + 1);
  }
  return out;
}

/** Games each pitcher was the listed home or away starter. */
async function fetchStarterGames(supabase: Supabase, pitcherIds: string[]): Promise<Map<string, Set<string>>> {
  const [home, away] = await Promise.all(
    (["starting_pitcher_home_id", "starting_pitcher_away_id"] as const).map((column) =>
      fetchAllRowsByIds<Record<string, string | null>>(
        pitcherIds,
        (chunk) => supabase.from("games").select(`id, ${column}`).in(column, chunk).order("id"),
        { label: `fetchStarterGames(${column})` }
      ).then((rows) => rows.map((r) => ({ id: r.id as string, pitcher_id: r[column] ?? null })))
    )
  );
  const starterGames = new Map<string, Set<string>>(pitcherIds.map((id) => [id, new Set<string>()]));
  for (const r of [...home, ...away]) {
    if (r.pitcher_id) starterGames.get(r.pitcher_id)?.add(r.id);
  }
  return starterGames;
}

export async function getPitcherOfficialTotalsForPlayers(
  playerIds: string[],
  options?: { calendarYear?: number | null }
): Promise<Record<string, PitcherOfficialTotals>> {
  const blank = (): PitcherOfficialTotals => ({ wins: 0, losses: 0, saves: 0 });
  const clean = [
    ...new Set(
      playerIds
        .filter((id) => typeof id === "string" && id.trim())
        .map((id) => id.trim())
    ),
  ];
  const out: Record<string, PitcherOfficialTotals> = {};
  for (const id of clean) out[id] = blank();

  const supabase = await getSupabase();
  if (!supabase || clean.length === 0) return out;

  const y = options?.calendarYear;
  const data = await fetchAllRows<Game>(
    () => {
      let q = supabase
        .from("games")
        .select("id, date, winning_pitcher_id, losing_pitcher_id, save_pitcher_id, final_score_home, final_score_away")
        .not("final_score_home", "is", null)
        .not("final_score_away", "is", null);
      if (y != null && Number.isFinite(y)) {
        q = q.gte("date", `${y}-01-01`).lte("date", `${y}-12-31`);
      }
      return q.order("id");
    },
    { throwOnError: true }
  );

  for (const row of data) {
    const g = row as Game;
    const wId = g.winning_pitcher_id?.trim() || null;
    const lId = g.losing_pitcher_id?.trim() || null;
    const sId = g.save_pitcher_id?.trim() || null;
    if (wId && out[wId] != null) out[wId].wins += 1;
    if (lId && out[lId] != null) out[lId].losses += 1;
    if (sId && out[sId] != null) out[sId].saves += 1;
  }

  return out;
}

/** Pitching stats: PAs where `pitcher_id` matches; GS = listed SP on `games` only when ≥1 PA exists for that game. */

export async function getPitchingStatsForPlayers(
  playerIds: string[],
  options?: { excludeGameId?: string | null }
): Promise<Record<string, PitchingStatsWithSplits>> {
  const supabase = await getSupabase();
  if (!supabase || playerIds.length === 0) return {};
  const clean = playerIds;
  if (clean.length === 0) return {};

  const excludeGid = options?.excludeGameId?.trim() || null;

  // Phase 1 — everything that depends only on the pitcher ids.
  const [pasRows, starterGames, saveRows, winRows, lossRows, eCountsPitch] = await Promise.all([
    getPlateAppearancesByPitchers(clean),
    fetchStarterGames(supabase, clean),
    fetchFinalizedDecisionGames(supabase, "save_pitcher_id", clean),
    fetchFinalizedDecisionGames(supabase, "winning_pitcher_id", clean),
    fetchFinalizedDecisionGames(supabase, "losing_pitcher_id", clean),
    fetchFieldingErrorCountsForPlayers(supabase, clean),
  ]);
  const officialSavesByPlayer = countDecisions(saveRows, clean, excludeGid);
  const officialWinsByPlayer = countDecisions(winRows, clean, excludeGid);
  const officialLossesByPlayer = countDecisions(lossRows, clean, excludeGid);

  const byPitcher = new Map<string, PlateAppearance[]>();
  const batterIds = new Set<string>();
  for (const p of pasRows) {
    if (!p.pitcher_id) continue;
    if (excludeGid && p.game_id === excludeGid) continue;
    const list = byPitcher.get(p.pitcher_id) ?? [];
    list.push(p);
    byPitcher.set(p.pitcher_id, list);
    if (p.batter_id) batterIds.add(p.batter_id);
  }

  const gameIds = [
    ...new Set(pasRows.map((p) => p.game_id).filter((gid): gid is string => typeof gid === "string" && gid.length > 0)),
  ];
  const paPitchIds = pasRows.map((p) => p.id).filter(Boolean) as string[];

  // Phase 2 — everything that depends on the PAs.
  const [gamePas, batterBatsById, pitchEventsPitching, gameSideRows] = await Promise.all([
    gameIds.length > 0 ? getPlateAppearancesForGames(gameIds) : Promise.resolve(pasRows),
    fetchBatterBats(supabase, batterIds),
    paPitchIds.length > 0 ? getPitchEventsForPaIds(paPitchIds) : Promise.resolve([]),
    fetchAllRowsByIds<Game>(
      gameIds,
      (chunk) =>
        supabase
          .from("games")
          .select("id, our_side, winning_pitcher_id, losing_pitcher_id, save_pitcher_id, final_score_home, final_score_away")
          .in("id", chunk)
          .order("id"),
      { label: "pitching venue games" }
    ),
  ]);
  const allPasForGames = excludeGid ? gamePas.filter((p) => p.game_id !== excludeGid) : gamePas;
  const eventsByPaIdPitching = groupPitchEventsByPaId(pitchEventsPitching);
  const gameOurSideById = gameOurSideByIdFromGames(gameSideRows);
  const gamesForVenueDecisions = gameSideRows;

  const result: Record<string, PitchingStatsWithSplits> = {};
  for (const playerId of clean) {
    const pas = byPitcher.get(playerId) ?? [];
    const starters = starterGames.get(playerId) ?? new Set<string>();
    const { pasL, pasR } = platoonPitchingPasSplits(pas, batterBatsById);
    const stats = pitchingStatsFromPAs(pas, starters, batterBatsById, eventsByPaIdPitching, {
      allPasForRunCharges: allPasForGames,
      officialSaves: officialSavesByPlayer.get(playerId) ?? 0,
      officialWins: officialWinsByPlayer.get(playerId) ?? 0,
      officialLosses: officialLossesByPlayer.get(playerId) ?? 0,
    });
    const base = stats ?? EMPTY_PITCHING_STATS_WITH_SPLITS();
    const eN = eCountsPitch[playerId] ?? 0;
    base.overall.e = eN;
    if (base.vsLHB) base.vsLHB.e = eN;
    if (base.vsRHB) base.vsRHB.e = eN;
    const home =
      gameOurSideById.size > 0
        ? buildPitchingStatsForVenue(
            pas,
            "home",
            gameOurSideById,
            playerId,
            starters,
            batterBatsById,
            eventsByPaIdPitching,
            allPasForGames,
            gamesForVenueDecisions
          )
        : null;
    const away =
      gameOurSideById.size > 0
        ? buildPitchingStatsForVenue(
            pas,
            "away",
            gameOurSideById,
            playerId,
            starters,
            batterBatsById,
            eventsByPaIdPitching,
            allPasForGames,
            gamesForVenueDecisions
          )
        : null;
    if (home) home.e = eN;
    if (away) away.e = eN;
    result[playerId] = {
      ...base,
      home,
      away,
      runnerSituations: buildPitchingRunnerSituationsForPitcher(
        pas,
        starters,
        batterBatsById,
        eventsByPaIdPitching,
        playerId,
        allPasForGames
      ),
      statsByFinalCount: buildPitchingStatsByFinalCountForSplits(
        pas,
        pasL,
        pasR,
        starters,
        batterBatsById,
        eventsByPaIdPitching,
        { allPasForRunCharges: allPasForGames }
      ),
    };
  }
  return applyLeague(result, await getActiveLeagueConstants());
}

/**
 * Pitching line for this pitcher on PAs where the batter was on our club’s side in that game
 * (`game_lineups.side === games.our_side`). Games without a saved lineup for our side contribute no PAs.
 */

export async function getPitchingStatsForPitcherVsOurClub(
  pitcherId: string
): Promise<PitchingStats | null> {
  const supabase = await getSupabase();
  if (!supabase || !pitcherId) return null;

  const allPitcherPas = await getPlateAppearancesByPitcher(pitcherId);
  if (allPitcherPas.length === 0) return null;

  const gameIds = [...new Set(allPitcherPas.map((p) => p.game_id).filter(Boolean))] as string[];
  const [gamesRows, lineupRows] = await Promise.all([
    fetchAllRowsByIds<Pick<Game, "id" | "our_side">>(
      gameIds,
      (chunk) => supabase.from("games").select("id, our_side").in("id", chunk).order("id"),
      { label: "vsOurClub games" }
    ),
    fetchAllRowsByIds<{ game_id: string; player_id: string; side: string }>(
      gameIds,
      (chunk) => supabase.from("game_lineups").select("game_id, player_id, side").in("game_id", chunk).order("id"),
      { label: "vsOurClub lineups" }
    ),
  ]);

  const gameOurSide = new Map<string, "home" | "away">();
  for (const row of gamesRows) {
    const g = row as Game;
    gameOurSide.set(g.id, g.our_side);
  }

  const ourBattersByGame = new Map<string, Set<string>>();
  for (const r of lineupRows) {
    const ourSide = gameOurSide.get(r.game_id);
    if (!ourSide || r.side !== ourSide) continue;
    const set = ourBattersByGame.get(r.game_id) ?? new Set<string>();
    set.add(r.player_id);
    ourBattersByGame.set(r.game_id, set);
  }

  const filteredPas = allPitcherPas.filter((pa) => ourBattersByGame.get(pa.game_id)?.has(pa.batter_id) ?? false);
  if (filteredPas.length === 0) return null;

  const filteredGameIds = [...new Set(filteredPas.map((p) => p.game_id))];
  const batterIds = new Set<string>();
  for (const pa of filteredPas) {
    if (pa.batter_id) batterIds.add(pa.batter_id);
  }
  const paPitchIds = filteredPas.map((p) => p.id).filter(Boolean) as string[];

  // Independent reads — run together.
  const [allPasForGames, batterBatsById, starterGames, pitchEventsPitching, decisionRowsVsOur, eCountsPitch] =
    await Promise.all([
      getPlateAppearancesForGames(filteredGameIds),
      fetchBatterBats(supabase, batterIds),
      fetchStarterGames(supabase, [pitcherId]),
      paPitchIds.length > 0 ? getPitchEventsForPaIds(paPitchIds) : Promise.resolve([]),
      fetchAllRowsByIds<Game>(
        filteredGameIds,
        (chunk) =>
          supabase
            .from("games")
            .select("id, save_pitcher_id, winning_pitcher_id, losing_pitcher_id, final_score_home, final_score_away")
            .in("id", chunk)
            .order("id"),
        { label: "vsOurClub decisions" }
      ),
      fetchFieldingErrorCountsForPlayers(supabase, [pitcherId]),
    ]);

  const fgSet = new Set(filteredGameIds);
  const startersForSample = new Set([...(starterGames.get(pitcherId) ?? [])].filter((id) => fgSet.has(id)));
  const eventsByPaIdPitching = groupPitchEventsByPaId(pitchEventsPitching);

  let savesVsOur = 0;
  let winsVsOur = 0;
  let lossesVsOur = 0;
  for (const g of decisionRowsVsOur) {
    const fh = g.final_score_home;
    const fa = g.final_score_away;
    if (fh == null || fa == null || Number.isNaN(Number(fh)) || Number.isNaN(Number(fa))) continue;
    if (g.save_pitcher_id === pitcherId) savesVsOur += 1;
    if (g.winning_pitcher_id === pitcherId) winsVsOur += 1;
    if (g.losing_pitcher_id === pitcherId) lossesVsOur += 1;
  }

  const withSplits = pitchingStatsFromPAs(
    filteredPas,
    startersForSample,
    batterBatsById,
    eventsByPaIdPitching,
    {
      allPasForRunCharges: allPasForGames,
      officialSaves: savesVsOur,
      officialWins: winsVsOur,
      officialLosses: lossesVsOur,
    }
  );
  if (!withSplits) return null;
  const eN = eCountsPitch[pitcherId] ?? 0;
  withSplits.overall.e = eN;
  return applyLeague(withSplits.overall, await getActiveLeagueConstants());
}

/**
 * Most recent game strictly before `beforeDate` (YYYY-MM-DD) where the pitcher has ≥1 PA on the mound.
 * Line is built only from that game’s PAs for this pitcher.
 */

export async function getPitcherLastOutingBefore(
  pitcherId: string,
  beforeDate: string,
  excludeGameId?: string | null
): Promise<{ game: Game; overall: PitchingStats } | null> {
  const supabase = await getSupabase();
  if (!supabase || !pitcherId?.trim()) return null;

  const rows = await fetchAllRows<{ game_id: string }>(
    () => supabase.from("plate_appearances").select("game_id").eq("pitcher_id", pitcherId).order("id"),
    { label: "getPitcherLastOutingBefore PAs" }
  );
  const gameIds = [
    ...new Set(
      rows
        .map((r) => r.game_id)
        .filter((id): id is string => typeof id === "string" && id.length > 0)
    ),
  ];
  if (gameIds.length === 0) return null;

  let candidates = await fetchAllRowsByIds<Game>(
    gameIds,
    (chunk) => supabase.from("games").select(GAME_COLUMNS).in("id", chunk).order("id"),
    { label: "getPitcherLastOutingBefore games" }
  );
  candidates = candidates.filter(
    (g) =>
      g.date < beforeDate &&
      (!excludeGameId || g.id !== excludeGameId)
  );
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const g = candidates[0]!;

  const allPas = await getPlateAppearancesByGame(g.id);
  const pasP = allPas.filter((p) => p.pitcher_id === pitcherId);
  if (pasP.length === 0) return null;

  const batterIds = [...new Set(pasP.map((p) => p.batter_id).filter(Boolean))];
  const paIds = pasP.map((p) => p.id).filter(Boolean) as string[];
  const [batterBatsById, pitchEvents] = await Promise.all([
    fetchBatterBats(supabase, batterIds),
    paIds.length > 0 ? getPitchEventsForPaIds(paIds) : Promise.resolve([]),
  ]);

  const started = new Set<string>();
  if (g.starting_pitcher_home_id === pitcherId || g.starting_pitcher_away_id === pitcherId) started.add(g.id);

  const eventsByPaId = groupPitchEventsByPaId(pitchEvents);

  const fin = isGameFinalized(g);
  const merged = pitchingStatsFromPAs(pasP, started, batterBatsById, eventsByPaId, {
    pitcherIdForRunCharge: pitcherId,
    allPasForRunCharges: allPas,
    officialSaves: fin && g.save_pitcher_id === pitcherId ? 1 : 0,
    officialWins: fin && g.winning_pitcher_id === pitcherId ? 1 : 0,
    officialLosses: fin && g.losing_pitcher_id === pitcherId ? 1 : 0,
  });
  if (!merged?.overall) return null;
  return applyLeague({ game: g, overall: merged.overall }, await getActiveLeagueConstants());
}

/** Team-level batting stats: all PAs for the given roster, single aggregate (AVG, OBP, SLG, OPS, HR, RBI, R, etc.). */

export async function getTeamPitchingStats(
  playerIds: string[]
): Promise<(PitchingStats & { pitchesTotal: number }) | null> {
  const supabase = await getSupabase();
  if (!supabase || playerIds.length === 0) return null;
  const ids = playerIds;
  if (ids.length === 0) return null;

  const [pas, teamSaveGames, eTeamPitch] = await Promise.all([
    getPlateAppearancesByPitchers(ids),
    // Finalized games only, same as each pitcher's own SV count.
    fetchFinalizedDecisionGames(supabase, "save_pitcher_id", ids),
    fetchFieldingErrorCountsForPlayers(supabase, ids),
  ]);
  if (pas.length === 0) return null;

  const gameIds = [...new Set(pas.map((p) => p.game_id).filter((g): g is string => Boolean(g)))];
  const batterIds = new Set<string>();
  for (const pa of pas) {
    if (pa.batter_id) batterIds.add(pa.batter_id);
  }
  const paTeamPitchIds = pas.map((p) => p.id).filter(Boolean) as string[];
  const [allPasForGames, batterBatsById, pitchEventsTeam] = await Promise.all([
    gameIds.length > 0 ? getPlateAppearancesForGames(gameIds) : Promise.resolve(pas),
    fetchBatterBats(supabase, batterIds),
    paTeamPitchIds.length > 0 ? getPitchEventsForPaIds(paTeamPitchIds) : Promise.resolve([]),
  ]);
  const eventsByPaIdTeam = groupPitchEventsByPaId(pitchEventsTeam);
  const teamOfficialSaves = teamSaveGames.length;

  const merged = pitchingStatsFromPAs(pas, new Set(), batterBatsById, eventsByPaIdTeam, {
    pitcherIdForRunCharge: null,
    officialSaves: teamOfficialSaves,
  });
  if (!merged?.overall) return null;

  const teamE = ids.reduce((s, id) => s + (eTeamPitch[id] ?? 0), 0);

  const pitchesTotal = pas.reduce((sum, p) => {
    const v = p.pitches_seen;
    return sum + (v != null && !Number.isNaN(v) ? v : 0);
  }, 0);

  const overall = {
    ...merged.overall,
    ir: inheritedRunnersBequeathedTeamTotal(ids, allPasForGames),
    irs: inheritedRunnersScoredInPasList(pas),
    e: teamE,
  };

  return applyLeague({ ...overall, pitchesTotal }, await getActiveLeagueConstants());
}

/** Same as getBattingStatsForPlayers but also returns vs LHP / vs RHP splits (by pitcher_hand on PAs). */

const EMPTY_RATE_LINE = (): PitchingRateLine => ({
  pa: 0,
  ip: 0,
  k7: 0,
  bb7: 0,
  h7: 0,
  hr7: 0,
  kPct: 0,
  bbPct: 0,
  pPa: null,
  strikePct: null,
  fpsPct: null,
});

const EMPTY_PITCHING_STATS = (): PitchingStats => ({
  g: 0,
  gs: 0,
  ip: 0,
  ipDisplay: "0",
  h: 0,
  abAgainst: 0,
  r: 0,
  ir: 0,
  irs: 0,
  er: 0,
  era: 0,
  hr: 0,
  so: 0,
  w: 0,
  l: 0,
  sv: 0,
  bb: 0,
  hbp: 0,
  fip: 0,
  whip: 0,
  e: 0,
  rates: EMPTY_RATE_LINE(),
});

const EMPTY_PITCHING_RUNNER_SPLIT = (): PitchingRunnerSituationSplit => ({
  combined: null,
  vsLHB: null,
  vsRHB: null,
});

const EMPTY_PITCHING_STATS_WITH_SPLITS = (): PitchingStatsWithSplits => ({
  overall: EMPTY_PITCHING_STATS(),
  vsLHB: null,
  vsRHB: null,
  home: null,
  away: null,
  runnerSituations: {
    basesEmpty: EMPTY_PITCHING_RUNNER_SPLIT(),
    runnersOn: EMPTY_PITCHING_RUNNER_SPLIT(),
    risp: EMPTY_PITCHING_RUNNER_SPLIT(),
    basesLoaded: EMPTY_PITCHING_RUNNER_SPLIT(),
  },
});

