import { describe, expect, it } from "vitest";
import type { PlateAppearance } from "@/lib/types";
import { battingStatsFromPAs } from "./battingStats";
import { DEFAULT_LEAGUE_CONSTANTS, leagueConstantsFromRow, type LeagueConstantsRow } from "./leagueConstants";

function pa(result: PlateAppearance["result"], i: number): PlateAppearance {
  return {
    id: `pa${i}`,
    game_id: "g1",
    batter_id: "b1",
    inning: 1,
    outs: 0,
    base_state: "000",
    score_diff: 0,
    count_balls: 0,
    count_strikes: 0,
    result,
    contact_quality: null,
    hit_direction: null,
  } as PlateAppearance;
}

const line = [pa("single", 1), pa("double", 2), pa("hr", 3), pa("bb", 4), pa("so", 5), pa("out", 6)];

const leonesRow: LeagueConstantsRow = {
  club: "leones",
  season: 2026,
  league_ops: "0.680",
  league_woba: "0.305",
  woba_scale: "1.250",
  w_bb: "0.700",
  w_hbp: "0.730",
  w_1b: "0.900",
  w_2b: "1.280",
  w_3b: "1.630",
  w_hr: "2.150",
  fip_constant: "3.40",
  league_era: "3.65",
  runs_per_pa: "0.1100",
  source: "test",
};

describe("league constants", () => {
  it("defaults keep the numbers the app always used", () => {
    expect(DEFAULT_LEAGUE_CONSTANTS.leagueOps).toBe(0.73);
    expect(DEFAULT_LEAGUE_CONSTANTS.fipConstant).toBe(3.1);
    const withDefault = battingStatsFromPAs(line)!;
    const explicit = battingStatsFromPAs(line, DEFAULT_LEAGUE_CONSTANTS)!;
    expect(explicit.opsPlus).toBe(withDefault.opsPlus);
    expect(explicit.woba).toBe(withDefault.woba);
  });

  it("parses a stored row (numeric columns arrive as strings)", () => {
    const c = leagueConstantsFromRow(leonesRow);
    expect(c.leagueOps).toBe(0.68);
    expect(c.wobaWeights.hr).toBe(2.15);
    expect(c.fipConstant).toBe(3.4);
    expect(c.runsPerPa).toBe(0.11);
  });

  it("measures OPS+ against the club's league", () => {
    const leones = leagueConstantsFromRow(leonesRow);
    const vsDefault = battingStatsFromPAs(line)!;
    const vsLeague = battingStatsFromPAs(line, leones)!;
    expect(vsLeague.ops).toBe(vsDefault.ops);
    expect(vsLeague.opsPlus).toBeGreaterThan(vsDefault.opsPlus);
  });

  it("falls back to defaults for missing or invalid values", () => {
    expect(leagueConstantsFromRow(null)).toBe(DEFAULT_LEAGUE_CONSTANTS);
    const c = leagueConstantsFromRow({ ...leonesRow, league_ops: "", w_bb: "-1" });
    expect(c.leagueOps).toBe(0.73);
    expect(c.wobaWeights.bb).toBe(0.69);
  });
});
