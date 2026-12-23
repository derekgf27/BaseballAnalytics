import { describe, expect, it } from "vitest";
import type { PlateAppearance } from "@/lib/types";
import { applyLeague } from "./applyLeague";
import { battingStatsFromPAs } from "./battingStats";
import {
  DEFAULT_LEAGUE_CONSTANTS,
  fipMinusFromFip,
  leagueConstantsFromTotals,
  wrcPlusFromWoba,
  type LeagueConstants,
} from "./leagueConstants";
import { aggregatePitchingTeamLine, buildPitchingStatsLine } from "./pitchingStats";

let n = 0;
function pa(result: PlateAppearance["result"], extra: Partial<PlateAppearance> = {}): PlateAppearance {
  n += 1;
  return {
    id: `pa${n}`,
    game_id: "g1",
    batter_id: "b1",
    pitcher_id: "p1",
    inning: 1,
    outs: 0,
    base_state: "000",
    score_diff: 0,
    count_balls: null,
    count_strikes: null,
    result,
    contact_quality: null,
    hit_direction: null,
    pitches_seen: null,
    strikes_thrown: null,
    first_pitch_strike: null,
    rbi: 0,
    ...extra,
  } as PlateAppearance;
}

const bat = {
  plateAppearances: 8057,
  atBats: 7000,
  hits: 1850,
  doubles: 360,
  triples: 40,
  homeRuns: 150,
  baseOnBalls: 800,
  intentionalWalks: 30,
  hitByPitch: 100,
  sacFlies: 60,
  runs: 1110,
};
const pit = { outs: 5463, earnedRuns: 960, homeRuns: 150, baseOnBalls: 800, hitBatsmen: 100, strikeOuts: 1600 };

describe("league constants from season totals", () => {
  const c = leagueConstantsFromTotals(bat, pit, "test");

  it("sets league wOBA to league OBP (intentional walks left out)", () => {
    const ubb = bat.baseOnBalls - bat.intentionalWalks;
    const obp = (bat.hits + ubb + bat.hitByPitch) / (bat.atBats + ubb + bat.hitByPitch + bat.sacFlies);
    expect(c.leagueWoba).toBeCloseTo(obp, 3);
    expect(c.wobaWeights.hr).toBeGreaterThan(c.wobaWeights.single);
    expect(c.wobaWeights.single).toBeGreaterThan(c.wobaWeights.bb);
  });

  it("FIP constant makes league FIP equal league ERA", () => {
    const ip = pit.outs / 3;
    const fip = (13 * pit.homeRuns + 3 * (pit.baseOnBalls + pit.hitBatsmen) - 2 * pit.strikeOuts) / ip + c.fipConstant;
    expect(fip).toBeCloseTo(c.leagueEra!, 1);
    expect(fipMinusFromFip(c.leagueEra!, ip, c)).toBe(100);
  });

  it("a league-average hitter has a 100 wRC+", () => {
    expect(wrcPlusFromWoba(c.leagueWoba!, 500, c)).toBe(100);
    expect(wrcPlusFromWoba(c.leagueWoba! + 0.03, 500, c)!).toBeGreaterThan(110);
  });

  it("has no wRC+ or FIP- without league numbers", () => {
    const none: LeagueConstants = { ...DEFAULT_LEAGUE_CONSTANTS, leagueWoba: null, leagueEra: null };
    expect(wrcPlusFromWoba(0.35, 100, none)).toBeUndefined();
    expect(fipMinusFromFip(4, 10, none)).toBeUndefined();
  });
});

describe("new batting stats", () => {
  it("ISO, BABIP and Pull%", () => {
    const s = battingStatsFromPAs([
      pa("single", { hit_direction: "pulled" }),
      pa("double", { hit_direction: "opposite_field" }),
      pa("hr", { hit_direction: "pulled" }),
      pa("out", { hit_direction: "up_the_middle" }),
      pa("so"),
      pa("bb"),
    ])!;
    expect(s.iso).toBeCloseTo((1 + 2 + 4) / 5 - 3 / 5, 6);
    // (H − HR) / (AB − SO − HR + SF) = 2 / 3
    expect(s.babip).toBeCloseTo(2 / 3, 6);
    expect(s.pullPct).toBeCloseTo(2 / 4, 6);
    expect(s.oppoPct).toBeCloseTo(1 / 4, 6);
    expect(s.wrcPlus).toBeTypeOf("number");
  });

  it("intentional walks do not add to wOBA", () => {
    const withIbb = battingStatsFromPAs([pa("single"), pa("out"), pa("ibb")])!;
    const without = battingStatsFromPAs([pa("single"), pa("out")])!;
    expect(withIbb.woba).toBeCloseTo(without.woba, 6);
  });
});

describe("applyLeague", () => {
  const leones = leagueConstantsFromTotals(bat, pit, "test");
  const pas = [pa("single"), pa("double"), pa("hr"), pa("bb"), pa("so"), pa("out"), pa("hbp")];

  it("matches computing with the league from the start", () => {
    const direct = battingStatsFromPAs(pas, leones)!;
    const later = applyLeague({ overall: battingStatsFromPAs(pas)!, vsL: null }, leones).overall;
    expect(later.opsPlus).toBe(direct.opsPlus);
    expect(later.woba).toBeCloseTo(direct.woba, 9);
    expect(later.wrcPlus).toBe(direct.wrcPlus);
  });

  it("leaves default-league lines unchanged", () => {
    const s = battingStatsFromPAs(pas)!;
    const copy = { ...s };
    applyLeague([s], DEFAULT_LEAGUE_CONSTANTS);
    expect(s.opsPlus).toBe(copy.opsPlus);
    expect(s.woba).toBeCloseTo(copy.woba, 12);
  });

  it("rescales pitching FIP and FIP- (single and staff lines)", () => {
    const direct = buildPitchingStatsLine(pas, new Set(), new Map(), null, leones)!;
    const later = applyLeague(buildPitchingStatsLine(pas, new Set(), new Map())!, leones);
    expect(later.fip).toBeCloseTo(direct.fip, 9);
    expect(later.fipMinus).toBe(direct.fipMinus);
    const staff = applyLeague(aggregatePitchingTeamLine([buildPitchingStatsLine(pas, new Set(), new Map())!]), leones)!;
    expect(staff.fip).toBeCloseTo(direct.fip, 9);
    expect(direct.babip).toBeCloseTo(2 / 3, 6);
    expect(direct.rates.kBbPct).toBeCloseTo((1 - 1) / 7, 6);
  });
});
