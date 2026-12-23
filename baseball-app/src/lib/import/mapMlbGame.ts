/**
 * Turns one game from the MLB Stats API live feed into what the app stores for a game: the game
 * row, both rosters, starting lineups, plate appearances and steals. Pure: no database, no
 * network. Player ids in the plan are `mlbPlayerKey(mlbId)`; the save step swaps in app ids.
 *
 * What the league's public feed really holds, and so what is imported:
 * - Results, runners, runs (earned or not, and the pitcher charged), RBI, errors: imported.
 * - Batted ball trajectory and the exact spot of the ball: imported (spray direction comes from it).
 * - Pitch-by-pitch: NOT imported. The feed logs every walk as four balls, nearly every strikeout as
 *   three strikes and every ball in play as one pitch, so counts and pitch logs would be made up.
 *   Imported PAs store no count, no pitches seen and no pitch log.
 * - Contact quality: NOT imported. Every batted ball in the feed is marked "medium".
 */
import type { ClubId } from "@/lib/clubs";
import { outsOnPlateAppearance, outsRecordedAgainstPitcher } from "@/lib/compute/pitchingStats";
import { RESULT_ALLOWS_HIT_DIRECTION } from "@/lib/paResultSets";
import type {
  BaserunningEventInsert,
  BattedBallType,
  GameLineupSlot,
  HitDirection,
  PAResult,
  PlateAppearance,
} from "@/lib/types";
import type { MlbBoxscoreTeam, MlbLiveFeed, MlbPerson, MlbPlay, MlbRunner } from "./mlbFeedTypes";

/** Stand-in player id used inside a plan until the save step resolves real app ids. */
export function mlbPlayerKey(mlbId: number): string {
  return `mlb:${mlbId}`;
}

export function mlbIdFromPlayerKey(key: string): number | null {
  const m = /^mlb:(\d+)$/.exec(key);
  return m ? Number(m[1]) : null;
}

export interface ImportPlayer {
  mlbId: number;
  name: string;
  jersey: string | null;
  positions: string[];
  primary_position: string | null;
  bats: "L" | "R" | "S" | null;
  throws: "L" | "R" | null;
  height_in: number | null;
  weight_lb: number | null;
  hometown: string | null;
  birth_date: string | null;
  /** null = our club's roster; otherwise the opponent team name. */
  opponent_team: string | null;
}

export interface ImportGame {
  mlb_game_pk: number;
  club: ClubId;
  data_source: "imported";
  date: string;
  game_time: string | null;
  home_team: string;
  away_team: string;
  our_side: "home" | "away";
  final_score_home: number | null;
  final_score_away: number | null;
  /** Player keys (see {@link mlbPlayerKey}). */
  starting_pitcher_home_id: string | null;
  starting_pitcher_away_id: string | null;
  winning_pitcher_id: string | null;
  losing_pitcher_id: string | null;
  save_pitcher_id: string | null;
}

/** A plate appearance as the app stores it, with player keys instead of app ids. */
export type ImportPa = Omit<PlateAppearance, "id" | "created_at" | "game_id"> & {
  /** MLB at-bat index, for messages. */
  atBatIndex: number;
};

export type ImportBaserunning = Omit<BaserunningEventInsert, "game_id">;

export interface ImportPlan {
  game: ImportGame;
  players: ImportPlayer[];
  lineups: Omit<GameLineupSlot, "game_id">[];
  pas: ImportPa[];
  baserunning: ImportBaserunning[];
  /** Things the app cannot store exactly; shown in the preview. */
  warnings: string[];
}

export interface MapOptions {
  club: ClubId;
  /** Our club's team name in the feed, e.g. "Leones de Ponce". */
  ourTeamName: string;
}

// ---------------------------------------------------------------------------------------------
// Result mapping
// ---------------------------------------------------------------------------------------------

/** Feed event types that are a finished plate appearance, and the app result for each. */
const PA_RESULT_BY_EVENT: Record<string, PAResult> = {
  single: "single",
  double: "double",
  triple: "triple",
  home_run: "hr",
  walk: "bb",
  intent_walk: "ibb",
  hit_by_pitch: "hbp",
  strikeout: "so",
  strikeout_double_play: "so",
  strikeout_triple_play: "so",
  field_out: "out",
  force_out: "fielders_choice",
  fielders_choice: "fielders_choice",
  fielders_choice_out: "fielders_choice",
  grounded_into_double_play: "gidp",
  double_play: "out",
  triple_play: "out",
  sac_fly: "sac_fly",
  sac_fly_double_play: "sac_fly",
  sac_bunt: "sac_bunt",
  sac_bunt_double_play: "sac_bunt",
  field_error: "reached_on_error",
  // Batter awarded first, error on the catcher (the app counts it as an at-bat).
  catcher_interf: "reached_on_error",
  fan_interference: "other",
  batter_interference: "out",
};

/** Feed events that end a half-inning before the batter finishes (caught stealing, pickoff, ...). */
function isUnfinishedPlateAppearance(eventType: string): boolean {
  return !(eventType in PA_RESULT_BY_EVENT);
}

function lastPitchCode(play: MlbPlay): string | null {
  const pitches = play.playEvents.filter((e) => e.isPitch);
  const last = pitches[pitches.length - 1];
  return last?.details.call?.code ?? last?.details.code ?? null;
}

function mapResult(play: MlbPlay, outsMade: number): PAResult {
  const ev = play.result.eventType;
  const base = PA_RESULT_BY_EVENT[ev];
  // A fielder's choice where nobody was put out: at-bat, no hit, no out.
  if (base === "fielders_choice" && outsMade === 0) return "other";
  if (base === "so" && lastPitchCode(play) === "C") return "so_looking";
  if (base === "out" && /foul territory/i.test(play.result.description ?? "")) return "foul_out";
  return base;
}

/**
 * Official scoring rule 9.15: a pinch hitter who enters with two strikes and strikes out leaves the
 * strikeout to the batter he replaced; one who enters ahead in the count (2-0, 2-1, 3-0, 3-1, 3-2)
 * and walks leaves the walk to him. Otherwise the batter who finished the at-bat is charged.
 */
function batterChargedForResult(play: MlbPlay, result: PAResult): number {
  const batter = play.matchup.batter.id;
  const subs = play.playEvents.filter(
    (e) => e.details.eventType === "offensive_substitution" && e.replacedPlayer?.id != null && e.player?.id === batter
  );
  const sub = subs[subs.length - 1];
  if (!sub?.replacedPlayer) return batter;
  const balls = sub.count?.balls ?? 0;
  const strikes = sub.count?.strikes ?? 0;
  const isStrikeout = result === "so" || result === "so_looking";
  const isWalk = result === "bb" || result === "ibb";
  if (isStrikeout && strikes >= 2) return sub.replacedPlayer.id;
  if (isWalk && (balls > strikes || (balls === 3 && strikes === 2)) && balls >= 2) return sub.replacedPlayer.id;
  return batter;
}

// ---------------------------------------------------------------------------------------------
// Batted balls
// ---------------------------------------------------------------------------------------------

/** Home plate in MLB chart coordinates (x grows toward right field, y toward home plate). */
const HOME_X = 125.42;
const HOME_Y = 198.27;
/** Spray angle (degrees from straight away center) under which a ball counts as up the middle. */
const MIDDLE_DEGREES = 15;

/** Angle from home plate: negative = left field side, positive = right field side. */
export function sprayAngleDegrees(x: number, y: number): number {
  return (Math.atan2(x - HOME_X, HOME_Y - y) * 180) / Math.PI;
}

export function hitDirectionFromCoords(x: number, y: number, batSide: "L" | "R"): HitDirection {
  const angle = sprayAngleDegrees(x, y);
  if (Math.abs(angle) < MIDDLE_DEGREES) return "up_the_middle";
  const towardLeft = angle < 0;
  return towardLeft === (batSide === "R") ? "pulled" : "opposite_field";
}

/** Fallback when the feed has a fielder but no coordinates. */
function hitDirectionFromFielder(location: string, batSide: "L" | "R"): HitDirection | null {
  const pos = location.charAt(0);
  if (pos === "1" || pos === "2" || pos === "8") return "up_the_middle";
  const leftSide = pos === "5" || pos === "6" || pos === "7";
  const rightSide = pos === "3" || pos === "4" || pos === "9";
  if (!leftSide && !rightSide) return null;
  return leftSide === (batSide === "R") ? "pulled" : "opposite_field";
}

const BATTED_BALL_BY_TRAJECTORY: Record<string, BattedBallType> = {
  ground_ball: "ground_ball",
  bunt_grounder: "ground_ball",
  line_drive: "line_drive",
  bunt_line_drive: "line_drive",
  fly_ball: "fly_ball",
  popup: "infield_fly",
  bunt_popup: "infield_fly",
};

// ---------------------------------------------------------------------------------------------
// Players
// ---------------------------------------------------------------------------------------------

const APP_POSITIONS = new Set(["P", "C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"]);

function appPosition(abbr: string | null | undefined): string | null {
  if (!abbr) return null;
  if (abbr === "TWP") return "P";
  return APP_POSITIONS.has(abbr) ? abbr : null;
}

/** `5' 8"` → 68. */
export function heightInches(height: string | null | undefined): number | null {
  const m = /(\d+)'\s*(\d+)?/.exec(height ?? "");
  if (!m) return null;
  const inches = Number(m[1]) * 12 + Number(m[2] ?? 0);
  return inches >= 48 && inches <= 96 ? inches : null;
}

function handCode<T extends string>(code: string | undefined, allowed: readonly T[]): T | null {
  return code && (allowed as readonly string[]).includes(code) ? (code as T) : null;
}

function buildPlayer(
  person: MlbPerson | undefined,
  box: MlbBoxscoreTeam,
  mlbId: number,
  opponentTeam: string | null
): ImportPlayer {
  const entry = box.players[`ID${mlbId}`];
  const played = (entry?.allPositions ?? []).map((p) => appPosition(p.abbreviation)).filter(Boolean) as string[];
  const primary = appPosition(person?.primaryPosition?.abbreviation) ?? played[0] ?? null;
  const positions = [...new Set([primary, ...played].filter((p): p is string => Boolean(p)))];
  const weight = person?.weight ?? null;
  const hometown = [person?.birthCity, person?.birthStateProvince, person?.birthCountry]
    .map((s) => s?.trim())
    .filter(Boolean)
    .join(", ");
  return {
    mlbId,
    name: (person?.fullName ?? entry?.person.fullName ?? `Player ${mlbId}`).trim(),
    jersey: entry?.jerseyNumber?.trim() || person?.primaryNumber?.trim() || null,
    positions,
    primary_position: primary,
    bats: handCode(person?.batSide?.code, ["L", "R", "S"] as const),
    throws: handCode(person?.pitchHand?.code, ["L", "R"] as const),
    height_in: heightInches(person?.height),
    weight_lb: weight != null && weight >= 80 && weight <= 350 ? weight : null,
    hometown: hometown || null,
    birth_date: person?.birthDate ?? null,
    opponent_team: opponentTeam,
  };
}

// ---------------------------------------------------------------------------------------------
// Bases
// ---------------------------------------------------------------------------------------------

const BASE_INDEX: Record<string, 0 | 1 | 2> = { "1B": 0, "2B": 1, "3B": 2 };

function baseStateString(occupied: [boolean, boolean, boolean]): string {
  return occupied.map((o) => (o ? "1" : "0")).join("");
}

/** Bases occupied when the batter came up: who was on after the last play, plus any runner
 * this play lists as starting on a base (e.g. the extra-inning runner on second). */
function baseStateAtStart(play: MlbPlay, previous: MlbPlay | null): string {
  const occ: [boolean, boolean, boolean] = [false, false, false];
  if (previous) {
    if (previous.matchup.postOnFirst) occ[0] = true;
    if (previous.matchup.postOnSecond) occ[1] = true;
    if (previous.matchup.postOnThird) occ[2] = true;
  }
  for (const r of play.runners) {
    const origin = r.movement.originBase;
    if (origin && origin in BASE_INDEX && r.details.runner.id !== play.matchup.batter.id) {
      occ[BASE_INDEX[origin]] = true;
    }
  }
  return baseStateString(occ);
}

function scoringRunners(play: MlbPlay): MlbRunner[] {
  return play.runners.filter((r) => r.movement.end === "score" && !r.movement.isOut);
}

const ERROR_CREDITS = new Set(["f_fielding_error", "f_throwing_error", "f_error_dropped_ball", "c_catcher_interf"]);

/** Every fielder charged with an error on the play: on runner credits, plus errors logged as
 * their own event (e.g. a dropped foul pop, which moves no runner). */
function errorFielderKeys(play: MlbPlay): string[] {
  const ids: string[] = [];
  for (const r of play.runners) {
    for (const c of r.credits ?? []) {
      if (ERROR_CREDITS.has(c.credit)) ids.push(mlbPlayerKey(c.player.id));
    }
  }
  for (const e of play.playEvents) {
    if (e.details.eventType === "error" && e.player?.id != null) ids.push(mlbPlayerKey(e.player.id));
  }
  return ids;
}

const STEAL_REASON = /^r_(stolen_base|caught_stealing|pickoff_caught_stealing)_(2b|3b|home)$/;

function baserunningFromPlay(play: MlbPlay, outsAtStart: number): ImportBaserunning[] {
  const out: ImportBaserunning[] = [];
  for (const r of play.runners) {
    const m = STEAL_REASON.exec(r.details.movementReason ?? "");
    if (!m) continue;
    const from = r.movement.start ?? r.movement.originBase;
    const fromBase = from && from in BASE_INDEX ? BASE_INDEX[from] : null;
    const ev = play.playEvents[r.details.playIndex ?? -1];
    const outsAfter = ev?.count?.outs ?? outsAtStart;
    const outs = Math.max(0, Math.min(2, r.movement.isOut ? outsAfter - 1 : outsAfter));
    out.push({
      inning: play.about.inning,
      inning_half: play.about.halfInning,
      outs,
      runner_id: mlbPlayerKey(r.details.runner.id),
      event_type: m[1] === "stolen_base" ? "sb" : "cs",
      batter_id: mlbPlayerKey(play.matchup.batter.id),
      from_base: fromBase,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Game
// ---------------------------------------------------------------------------------------------

/** "HH:MM:SS" local time at the ballpark. */
function localGameTime(iso: string | undefined, timeZone: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("hour")}:${get("minute")}:${get("second")}`;
}

export function isFinishedGame(feed: MlbLiveFeed): boolean {
  const state = feed.gameData.status.detailedState ?? "";
  return feed.gameData.status.abstractGameState === "Final" && /^(Final|Game Over|Completed Early)/.test(state);
}

function starters(box: MlbBoxscoreTeam): { slot: number; mlbId: number; position: string | null }[] {
  const out: { slot: number; mlbId: number; position: string | null }[] = [];
  for (const id of box.batters) {
    const p = box.players[`ID${id}`];
    const order = Number(p?.battingOrder ?? NaN);
    if (!Number.isFinite(order) || order % 100 !== 0) continue;
    const slot = order / 100;
    if (slot < 1 || slot > 9) continue;
    out.push({ slot, mlbId: id, position: appPosition(p?.allPositions?.[0]?.abbreviation ?? p?.position?.abbreviation) });
  }
  return out.sort((a, b) => a.slot - b.slot);
}

export function mapMlbGame(feed: MlbLiveFeed, options: MapOptions): ImportPlan {
  const { gameData, liveData } = feed;
  const home = gameData.teams.home;
  const away = gameData.teams.away;
  const ourName = options.ourTeamName.trim().toLowerCase();
  const ourSide: "home" | "away" | null =
    home.name.trim().toLowerCase() === ourName ? "home" : away.name.trim().toLowerCase() === ourName ? "away" : null;
  if (!ourSide) throw new Error(`${options.ourTeamName} did not play in game ${feed.gamePk}`);
  if (!isFinishedGame(feed)) throw new Error(`Game ${feed.gamePk} is not final (${gameData.status.detailedState})`);

  const warnings: string[] = [];
  const box = liveData.boxscore.teams;

  // Players: everyone who batted or pitched for either team.
  const players = new Map<number, ImportPlayer>();
  for (const side of ["home", "away"] as const) {
    const team = box[side];
    const opponentTeam = side === ourSide ? null : gameData.teams[side].name;
    for (const id of [...team.batters, ...team.pitchers]) {
      if (!players.has(id)) players.set(id, buildPlayer(gameData.players[`ID${id}`], team, id, opponentTeam));
    }
  }
  const key = (id: number | undefined | null) => (id != null ? mlbPlayerKey(id) : null);
  const ensurePlayer = (id: number, side: "home" | "away") => {
    if (players.has(id)) return;
    const opponentTeam = side === ourSide ? null : gameData.teams[side].name;
    players.set(id, buildPlayer(gameData.players[`ID${id}`], box[side], id, opponentTeam));
  };

  // Lineups: the starting nine for each side.
  const lineups: Omit<GameLineupSlot, "game_id">[] = [];
  for (const side of ["home", "away"] as const) {
    const list = starters(box[side]);
    if (list.length !== 9) warnings.push(`${gameData.teams[side].name}: found ${list.length} starters instead of 9.`);
    for (const s of list) lineups.push({ side, slot: s.slot, player_id: mlbPlayerKey(s.mlbId), position: s.position });
  }

  // Plate appearances and steals, in order.
  const plays = [...liveData.plays.allPlays].sort((a, b) => a.about.atBatIndex - b.about.atBatIndex);
  const pas: ImportPa[] = [];
  const baserunning: ImportBaserunning[] = [];
  let previous: MlbPlay | null = null;
  for (const play of plays) {
    const sameHalf =
      previous != null &&
      previous.about.inning === play.about.inning &&
      previous.about.halfInning === play.about.halfInning;
    const prevInHalf = sameHalf ? previous : null;
    const outsAtStart = prevInHalf ? Math.min(2, prevInHalf.count.outs) : 0;
    const battingSide = play.about.halfInning === "top" ? "away" : "home";
    const fieldingSide = battingSide === "home" ? "away" : "home";
    ensurePlayer(play.matchup.batter.id, battingSide);
    ensurePlayer(play.matchup.pitcher.id, fieldingSide);
    for (const r of play.runners) ensurePlayer(r.details.runner.id, battingSide);

    baserunning.push(...baserunningFromPlay(play, outsAtStart));
    const ev = play.result.eventType;
    const label = `Inning ${play.about.inning} ${play.about.halfInning}, ${play.matchup.batter.fullName ?? play.matchup.batter.id}`;

    const outsMade = Math.max(0, play.count.outs - outsAtStart);

    if (isUnfinishedPlateAppearance(ev)) {
      // The half-inning ended (or the batter was replaced) on the bases before the at-bat
      // finished. Keep its outs, runs and errors on the last PA of this half-inning, preferring
      // one by the same pitcher, so every pitcher's line and the linescore stay right.
      const pitcherKey = mlbPlayerKey(play.matchup.pitcher.id);
      const inHalf = pas.filter((p) => p.inning === play.about.inning && p.inning_half === play.about.halfInning);
      const target = [...inHalf].reverse().find((p) => p.pitcher_id === pitcherKey) ?? inHalf[inHalf.length - 1];
      if (!target) {
        warnings.push(`${label}: "${play.result.event ?? ev}" came before any plate appearance in the inning and was not stored.`);
      } else {
        target.outs_on_play = Math.min(4, outsOnPlateAppearance(target) + outsMade);
        const scorers = scoringRunners(play);
        target.runs_scored_player_ids = [...(target.runs_scored_player_ids ?? []), ...scorers.map((r) => mlbPlayerKey(r.details.runner.id))];
        target.unearned_runs_scored_player_ids = [
          ...(target.unearned_runs_scored_player_ids ?? []),
          ...scorers.filter((r) => r.details.earned === false).map((r) => mlbPlayerKey(r.details.runner.id)),
        ];
        const charged = { ...(target.runs_scored_charged_pitcher_by_scorer ?? {}) };
        for (const r of scorers) {
          const resp = r.details.responsiblePitcher?.id ?? play.matchup.pitcher.id;
          if (mlbPlayerKey(resp) !== target.pitcher_id) charged[mlbPlayerKey(r.details.runner.id)] = mlbPlayerKey(resp);
        }
        target.runs_scored_charged_pitcher_by_scorer = charged;
        const errs = errorFielderKeys(play);
        if (errs.length > 0) {
          target.error_fielder_ids = [...(target.error_fielder_ids ?? []), ...errs];
          target.error_fielder_id = target.error_fielder_id ?? errs[0] ?? null;
        }
        warnings.push(
          `${label}: the inning ended on "${play.result.event ?? ev}" before the at-bat finished; its out` +
            (scorers.length > 0 ? `, ${scorers.length} run(s)` : "") +
            (errs.length > 0 ? `, ${errs.length} error(s)` : "") +
            " are kept on the previous plate appearance."
        );
      }
      previous = play;
      continue;
    }
    const result = mapResult(play, outsMade);
    // Outs the result alone does not explain (runner out on the bases, double play, dropped third strike).
    const outsOnPlay = outsRecordedAgainstPitcher(result) === outsMade ? null : outsMade;
    const chargedBatterId = batterChargedForResult(play, result);
    if (chargedBatterId !== play.matchup.batter.id) {
      ensurePlayer(chargedBatterId, battingSide);
      warnings.push(
        `${label}: pinch hitter came in during the at-bat; the result is charged to the batter he replaced (official scoring rule 9.15).`
      );
    }
    if (ev === "catcher_interf") {
      warnings.push(`${label}: catcher's interference is stored as reached on error (error on the catcher); the app counts it as an at-bat.`);
    }
    if (ev === "fan_interference") {
      warnings.push(`${label}: fan interference is stored as "other".`);
    }
    const baseState = baseStateAtStart(play, prevInHalf);
    const batSide = play.matchup.batSide?.code === "L" ? "L" : "R";
    const hitEvent = [...play.playEvents].reverse().find((e) => e.hitData);
    const hd = hitEvent?.hitData ?? null;
    const cx = hd?.coordinates?.coordX ?? null;
    const cy = hd?.coordinates?.coordY ?? null;
    const allowsDirection = RESULT_ALLOWS_HIT_DIRECTION.has(result);
    let hitDirection: HitDirection | null = null;
    if (allowsDirection && cx != null && cy != null) hitDirection = hitDirectionFromCoords(cx, cy, batSide);
    else if (allowsDirection && hd?.location) hitDirection = hitDirectionFromFielder(hd.location, batSide);
    const battedBall = allowsDirection && hd?.trajectory ? BATTED_BALL_BY_TRAJECTORY[hd.trajectory] ?? null : null;

    const pitcherId = mlbPlayerKey(play.matchup.pitcher.id);
    const scorers = scoringRunners(play);
    const runsScored = scorers.map((r) => mlbPlayerKey(r.details.runner.id));
    const unearned = scorers.filter((r) => r.details.earned === false).map((r) => mlbPlayerKey(r.details.runner.id));
    const charged: Record<string, string> = {};
    for (const r of scorers) {
      const resp = r.details.responsiblePitcher?.id;
      if (resp != null && mlbPlayerKey(resp) !== pitcherId) charged[mlbPlayerKey(r.details.runner.id)] = mlbPlayerKey(resp);
    }
    // Every error the league charged on the play (the box score counts them all).
    const errorKeys = result === "hr" ? [] : errorFielderKeys(play);
    const pitchHand = play.matchup.pitchHand?.code;

    pas.push({
      atBatIndex: play.about.atBatIndex,
      batter_id: mlbPlayerKey(chargedBatterId),
      inning: play.about.inning,
      outs: outsAtStart,
      base_state: baseState,
      score_diff: 0,
      count_balls: null,
      count_strikes: null,
      result,
      contact_quality: null,
      hit_direction: hitDirection,
      batted_ball_type: battedBall,
      hit_coord_x: allowsDirection && cx != null ? Math.round(cx * 100) / 100 : null,
      hit_coord_y: allowsDirection && cy != null ? Math.round(cy * 100) / 100 : null,
      pitches_seen: null,
      strikes_thrown: null,
      first_pitch_strike: null,
      rbi: play.result.rbi ?? 0,
      runs_scored_player_ids: runsScored,
      unearned_runs_scored_player_ids: unearned,
      runs_scored_charged_pitcher_by_scorer: charged,
      pitcher_hand: pitchHand === "L" || pitchHand === "R" ? pitchHand : null,
      pitcher_id: pitcherId,
      error_fielder_id: errorKeys[0] ?? null,
      error_fielder_ids: errorKeys,
      inning_half: play.about.halfInning,
      outs_on_play: outsOnPlay,
      notes: null,
    });
    previous = play;
  }

  const decisions = liveData.decisions ?? {};
  const tz = gameData.venue?.timeZone?.id ?? "America/Puerto_Rico";
  const game: ImportGame = {
    mlb_game_pk: feed.gamePk,
    club: options.club,
    data_source: "imported",
    date: gameData.datetime.officialDate,
    game_time: localGameTime(gameData.datetime.dateTime, tz),
    home_team: home.name.trim(),
    away_team: away.name.trim(),
    our_side: ourSide,
    final_score_home: liveData.linescore.teams.home.runs ?? null,
    final_score_away: liveData.linescore.teams.away.runs ?? null,
    starting_pitcher_home_id: key(box.home.pitchers[0]),
    starting_pitcher_away_id: key(box.away.pitchers[0]),
    winning_pitcher_id: key(decisions.winner?.id),
    losing_pitcher_id: key(decisions.loser?.id),
    save_pitcher_id: key(decisions.save?.id),
  };

  return { game, players: [...players.values()], lineups, pas, baserunning, warnings };
}
