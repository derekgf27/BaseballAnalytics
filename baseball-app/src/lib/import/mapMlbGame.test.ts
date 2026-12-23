import { describe, expect, it } from "vitest";
import { buildPitchingStatsLine } from "@/lib/compute/pitchingStats";
import { planPlateAppearances } from "./checkImportPlan";
import { heightInches, hitDirectionFromCoords, mapMlbGame, mlbPlayerKey } from "./mapMlbGame";
import type { MlbBoxscoreTeam, MlbLiveFeed, MlbPlay, MlbPlayEvent, MlbRunner } from "./mlbFeedTypes";
import { saveImportPlan, type Rest } from "./saveImportPlan";

// Ponce (home) batters 1–3, pitcher 10; Santurce (away) batters 21–23, pitchers 30 and 31.
const PONCE = "Leones de Ponce";
const SANTURCE = "Cangrejeros de Santurce";

function pitch(code: string): MlbPlayEvent {
  return { isPitch: true, type: "pitch", details: { call: { code } } };
}

function batterRunner(batter: number, end: string | null, extra: Partial<MlbRunner["movement"]> = {}, credits: MlbRunner["credits"] = []): MlbRunner {
  return {
    movement: { originBase: null, start: null, end, ...extra },
    details: { runner: { id: batter }, earned: true, playIndex: 0 },
    credits,
  };
}

let atBat = 0;
function play(p: {
  inning: number;
  half: "top" | "bottom";
  batter: number;
  pitcher: number;
  eventType: string;
  event?: string;
  outs: number;
  rbi?: number;
  pitches?: MlbPlayEvent[];
  runners?: MlbRunner[];
  description?: string;
  post?: { first?: number; second?: number; third?: number };
  batSide?: "L" | "R";
}): MlbPlay {
  return {
    result: { eventType: p.eventType, event: p.event ?? p.eventType, rbi: p.rbi ?? 0, description: p.description ?? "" },
    about: { atBatIndex: atBat++, halfInning: p.half, inning: p.inning, isComplete: true },
    count: { balls: 0, strikes: 0, outs: p.outs },
    matchup: {
      batter: { id: p.batter, fullName: `Batter ${p.batter}` },
      batSide: { code: p.batSide ?? "R" },
      pitcher: { id: p.pitcher },
      pitchHand: { code: "R" },
      postOnFirst: p.post?.first ? { id: p.post.first } : null,
      postOnSecond: p.post?.second ? { id: p.post.second } : null,
      postOnThird: p.post?.third ? { id: p.post.third } : null,
    },
    runners: p.runners ?? [],
    playEvents: p.pitches ?? [pitch("X")],
  };
}

function boxTeam(id: number, name: string, batters: number[], pitchers: number[]): MlbBoxscoreTeam {
  const players: MlbBoxscoreTeam["players"] = {};
  batters.forEach((b, i) => {
    players[`ID${b}`] = { person: { id: b, fullName: `Batter ${b}` }, jerseyNumber: String(b), battingOrder: `${(i + 1) * 100}`, allPositions: [{ abbreviation: "CF" }] };
  });
  for (const p of pitchers) players[`ID${p}`] = { person: { id: p, fullName: `Pitcher ${p}` }, allPositions: [{ abbreviation: "P" }] };
  return { team: { id, name }, batters, pitchers, players };
}

function buildFeed(): MlbLiveFeed {
  atBat = 0;
  const plays: MlbPlay[] = [
    // Top 1 (Santurce bats, Ponce pitcher 10)
    play({ inning: 1, half: "top", batter: 21, pitcher: 10, eventType: "strikeout", outs: 1, pitches: [pitch("S"), pitch("S"), pitch("C")] }),
    play({ inning: 1, half: "top", batter: 23, pitcher: 10, eventType: "field_out", outs: 2 }),
    // Dropped third strike: batter reaches, no out.
    play({
      inning: 1, half: "top", batter: 22, pitcher: 10, eventType: "strikeout", outs: 2,
      pitches: [pitch("S"), pitch("S"), pitch("S")],
      runners: [batterRunner(22, "1B", {}, [{ player: { id: 2 }, credit: "f_error_dropped_ball" }])],
      post: { first: 22 },
    }),
    // Inning ends on a caught stealing before batter 21 finishes.
    play({
      inning: 1, half: "top", batter: 21, pitcher: 10, eventType: "caught_stealing_2b", event: "Caught Stealing 2B", outs: 3,
      pitches: [pitch("B")],
      runners: [{ movement: { originBase: "1B", start: "1B", end: null, isOut: true }, details: { runner: { id: 22 }, movementReason: "r_caught_stealing_2b", playIndex: 1 } }],
    }),
    // Bottom 1 (Ponce bats vs 30, then 31)
    play({
      inning: 1, half: "bottom", batter: 1, pitcher: 30, eventType: "double", outs: 0, batSide: "L",
      pitches: [{ isPitch: true, details: { call: { code: "D" } }, hitData: { trajectory: "line_drive", hardness: "medium", location: "9", coordinates: { coordX: 200, coordY: 120 } } }],
      post: { second: 1 },
    }),
    // Fielder's choice that puts nobody out (throwing error on the play).
    play({
      inning: 1, half: "bottom", batter: 2, pitcher: 30, eventType: "fielders_choice", outs: 0,
      runners: [batterRunner(2, "1B", {}, [{ player: { id: 21 }, credit: "f_throwing_error" }])],
      post: { first: 2, second: 1 },
    }),
    // Pitching change to 31; a single scores batter 1, charged to pitcher 30 and unearned.
    play({
      inning: 1, half: "bottom", batter: 3, pitcher: 31, eventType: "single", outs: 0, rbi: 1,
      runners: [
        { movement: { originBase: "2B", start: "2B", end: "score" }, details: { runner: { id: 1 }, earned: false, responsiblePitcher: { id: 30 }, playIndex: 0 } },
        batterRunner(3, "1B"),
      ],
      post: { first: 3, second: 2 },
    }),
    // Pinch hitter 4 comes in with two strikes for batter 1 and strikes out: charged to batter 1.
    play({
      inning: 1, half: "bottom", batter: 4, pitcher: 31, eventType: "strikeout", outs: 1,
      pitches: [
        pitch("S"),
        pitch("S"),
        { type: "action", isPitch: false, player: { id: 4 }, replacedPlayer: { id: 1 }, count: { balls: 0, strikes: 2, outs: 0 }, details: { eventType: "offensive_substitution" } },
        pitch("S"),
      ],
      post: { first: 3, second: 2 },
    }),
    play({ inning: 1, half: "bottom", batter: 2, pitcher: 31, eventType: "grounded_into_double_play", outs: 3 }),
  ];
  return {
    gamePk: 999,
    gameData: {
      datetime: { dateTime: "2026-11-05T23:21:00Z", officialDate: "2026-11-05" },
      status: { abstractGameState: "Final", detailedState: "Final" },
      teams: { home: { id: 689, name: PONCE }, away: { id: 1, name: SANTURCE } },
      players: {
        ID1: { id: 1, fullName: "Batter 1", height: "6' 1\"", weight: 190, batSide: { code: "L" }, pitchHand: { code: "R" }, primaryPosition: { abbreviation: "CF" }, birthCity: "Ponce", birthCountry: "Puerto Rico" },
      },
      venue: { timeZone: { id: "America/Puerto_Rico" } },
    },
    liveData: {
      plays: { allPlays: plays },
      linescore: { teams: { home: { runs: 1, hits: 2, errors: 0 }, away: { runs: 0, hits: 0, errors: 1 } } },
      boxscore: {
        teams: {
          home: boxTeam(689, PONCE, [1, 2, 3, 4], [10]),
          away: boxTeam(1, SANTURCE, [21, 22, 23], [30, 31]),
        },
      },
      decisions: { winner: { id: 10 }, loser: { id: 30 } },
    },
  };
}

const plan = () => mapMlbGame(buildFeed(), { club: "leones", ourTeamName: PONCE });

describe("mapMlbGame", () => {
  it("maps the game row", () => {
    const g = plan().game;
    expect(g).toMatchObject({
      mlb_game_pk: 999,
      club: "leones",
      data_source: "imported",
      date: "2026-11-05",
      game_time: "19:21:00",
      our_side: "home",
      home_team: PONCE,
      away_team: SANTURCE,
      winning_pitcher_id: mlbPlayerKey(10),
      losing_pitcher_id: mlbPlayerKey(30),
      starting_pitcher_away_id: mlbPlayerKey(30),
    });
  });

  it("tags opponents and keeps Leones on our roster", () => {
    const players = plan().players;
    expect(players.find((p) => p.mlbId === 1)).toMatchObject({ opponent_team: null, height_in: 73, bats: "L", hometown: "Ponce, Puerto Rico" });
    expect(players.find((p) => p.mlbId === 21)?.opponent_team).toBe(SANTURCE);
  });

  it("stores no pitch counts or pitch logs (the feed's pitch data is not real)", () => {
    for (const pa of plan().pas) {
      expect(pa.count_balls).toBeNull();
      expect(pa.pitches_seen).toBeNull();
      expect(pa.contact_quality).toBeNull();
    }
  });

  it("maps results, including the special cases", () => {
    const results = plan().pas.map((p) => p.result);
    // CS ending the top of the 1st is not a PA.
    expect(results).toEqual(["so_looking", "out", "so", "double", "other", "single", "so", "gidp"]);
  });

  it("keeps outs the result alone does not explain", () => {
    const pas = plan().pas;
    // Dropped third strike: no out on the play, plus the inning-ending caught stealing after it.
    expect(pas[2].outs_on_play).toBe(1);
    expect(pas[0].outs_on_play).toBeNull();
    const pitcher10 = buildPitchingStatsLine(
      planPlateAppearances(plan()).filter((p) => p.pitcher_id === mlbPlayerKey(10)),
      new Set(),
      new Map()
    );
    expect(pitcher10?.ipDisplay).toBe("1");
  });

  it("keeps every error charged on the play", () => {
    const pas = plan().pas;
    expect(pas[2].error_fielder_ids).toEqual([mlbPlayerKey(2)]);
    expect(pas[4].error_fielder_ids).toEqual([mlbPlayerKey(21)]);
  });

  it("tracks outs and runners before each PA", () => {
    const pas = plan().pas;
    expect(pas[2]).toMatchObject({ outs: 2, base_state: "000" });
    expect(pas[5]).toMatchObject({ outs: 0, base_state: "110" });
    expect(pas[7]).toMatchObject({ outs: 1, base_state: "110" });
  });

  it("credits runs, unearned runs and the pitcher responsible", () => {
    const single = plan().pas[5];
    expect(single.rbi).toBe(1);
    expect(single.runs_scored_player_ids).toEqual([mlbPlayerKey(1)]);
    expect(single.unearned_runs_scored_player_ids).toEqual([mlbPlayerKey(1)]);
    expect(single.runs_scored_charged_pitcher_by_scorer).toEqual({ [mlbPlayerKey(1)]: mlbPlayerKey(30) });
  });

  it("charges a two-strike pinch-hit strikeout to the batter replaced", () => {
    expect(plan().pas[6].batter_id).toBe(mlbPlayerKey(1));
  });

  it("records batted balls and steals", () => {
    const p = plan();
    // Left-handed batter, ball to right field: pulled.
    expect(p.pas[3]).toMatchObject({ batted_ball_type: "line_drive", hit_direction: "pulled", hit_coord_x: 200, hit_coord_y: 120 });
    expect(p.baserunning).toEqual([
      expect.objectContaining({ event_type: "cs", runner_id: mlbPlayerKey(22), from_base: 0, inning: 1, inning_half: "top" }),
    ]);
  });

  it("takes both starting lineups", () => {
    const lineups = plan().lineups;
    expect(lineups.filter((l) => l.side === "home").map((l) => l.slot)).toEqual([1, 2, 3, 4]);
  });

  it("refuses games the club did not play or that are not final", () => {
    expect(() => mapMlbGame(buildFeed(), { club: "leones", ourTeamName: "Gigantes de Carolina" })).toThrow();
    const feed = buildFeed();
    feed.gameData.status = { abstractGameState: "Live", detailedState: "In Progress" };
    expect(() => mapMlbGame(feed, { club: "leones", ourTeamName: PONCE })).toThrow();
  });
});

describe("helpers", () => {
  it("reads spray direction from the ball's spot and the batter's side", () => {
    expect(hitDirectionFromCoords(60, 100, "R")).toBe("pulled");
    expect(hitDirectionFromCoords(60, 100, "L")).toBe("opposite_field");
    expect(hitDirectionFromCoords(126, 60, "R")).toBe("up_the_middle");
  });

  it("parses heights", () => {
    expect(heightInches("5' 8\"")).toBe(68);
    expect(heightInches(null)).toBeNull();
  });
});

describe("saveImportPlan", () => {
  function fakeRest(failOn?: string) {
    const calls: { method: string; path: string; body?: unknown }[] = [];
    let n = 0;
    const rest: Rest = async <T,>(method: string, path: string, body?: unknown) => {
      calls.push({ method, path, body });
      if (failOn && method === "POST" && path.startsWith(failOn)) throw new Error("boom");
      if (method === "GET" && path.startsWith("players")) return [] as T;
      if (method === "POST" && path.startsWith("players")) {
        return (body as { mlb_person_id: number }[]).map((p) => ({ id: `app-${p.mlb_person_id}`, mlb_person_id: p.mlb_person_id })) as T;
      }
      if (method === "POST" && path.startsWith("games")) return [{ id: `game-${++n}` }] as T;
      return null as T;
    };
    return { rest, calls };
  }

  it("creates players, then the game, then PAs in order with app ids", async () => {
    const { rest, calls } = fakeRest();
    const p = plan();
    const res = await saveImportPlan(rest, p, PONCE);
    expect(res.created).toBe(p.players.length);
    const paCalls = calls.filter((c) => c.path === "plate_appearances");
    expect(paCalls).toHaveLength(p.pas.length);
    const first = paCalls[0].body as Record<string, unknown>;
    expect(first).toMatchObject({ game_id: "game-1", batter_id: "app-21", pitcher_id: "app-10", count_balls: null });
    expect(first).not.toHaveProperty("atBatIndex");
    const single = paCalls[5].body as Record<string, unknown>;
    expect(single.runs_scored_charged_pitcher_by_scorer).toEqual({ "app-1": "app-30" });
    const order = calls.map((c) => `${c.method} ${c.path.split("?")[0]}`);
    expect(order.indexOf("POST games")).toBeLessThan(order.indexOf("POST plate_appearances"));
    expect(JSON.stringify(calls.map((c) => c.body))).not.toContain("mlb:");
  });

  it("deletes the game again when a later step fails", async () => {
    const { rest, calls } = fakeRest("baserunning_events");
    await expect(saveImportPlan(rest, plan(), PONCE)).rejects.toThrow(/deleted/);
    expect(calls.at(-1)).toMatchObject({ method: "DELETE", path: "games?id=eq.game-1" });
  });
});
