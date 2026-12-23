import { DEFAULT_LEAGUE_CONSTANTS } from "./leagueConstants";
import { describe, expect, it } from "vitest";
import {
  battingStatsFromPAs,
  fieldingErrorsByPlayerFromPas,
  isBasesLoaded,
  isRisp,
  lineupAggregateFromBattingStats,
  normBaseState,
} from "@/lib/compute/battingStats";
import { pa, pas } from "@/test/factories";

describe("base state helpers", () => {
  it("normalizes malformed base states to three bits", () => {
    expect(normBaseState(null)).toBe("000");
    expect(normBaseState("1")).toBe("001");
    expect(normBaseState("1x1")).toBe("101");
    expect(normBaseState("1111")).toBe("111");
  });

  it("RISP means a runner on 2nd and/or 3rd, not 1st only", () => {
    expect(isRisp("100")).toBe(false);
    expect(isRisp("000")).toBe(false);
    expect(isRisp("010")).toBe(true);
    expect(isRisp("001")).toBe(true);
    expect(isRisp("111")).toBe(true);
    expect(isBasesLoaded("111")).toBe(true);
    expect(isBasesLoaded("110")).toBe(false);
  });
});

describe("battingStatsFromPAs", () => {
  it("returns null with no plate appearances", () => {
    expect(battingStatsFromPAs([])).toBeNull();
  });

  it("computes the slash line for a simple sample", () => {
    // 10 PA: 2 singles, 1 double, 1 HR, 1 BB, 1 HBP, 3 outs, 1 SO
    const s = battingStatsFromPAs([
      ...pas("single", 2),
      pa("double"),
      pa("hr"),
      pa("bb"),
      pa("hbp"),
      ...pas("out", 3),
      pa("so"),
    ])!;
    expect(s.pa).toBe(10);
    expect(s.ab).toBe(8);
    expect(s.h).toBe(4);
    expect(s.avg).toBeCloseTo(4 / 8);
    expect(s.obp).toBeCloseTo(6 / 10);
    // TB = 2 + 2 + 4 = 8
    expect(s.slg).toBeCloseTo(8 / 8);
    expect(s.ops).toBeCloseTo(0.6 + 1.0);
    expect(s.kPct).toBeCloseTo(0.1);
  });

  it("removes sacrifices from AB; OBP counts sac flies but not sac bunts", () => {
    // 1 single, 1 out, 1 sac fly, 1 sac bunt → AB 2, OBP = 1 / (2 + 0 + 0 + 1)
    const s = battingStatsFromPAs([pa("single"), pa("out"), pa("sac_fly"), pa("sac_bunt")])!;
    expect(s.ab).toBe(2);
    expect(s.sf).toBe(1);
    expect(s.sh).toBe(1);
    expect(s.avg).toBeCloseTo(0.5);
    expect(s.obp).toBeCloseTo(1 / 3);
  });

  it("treats legacy 'sac' as a sac fly and counts IBB as a walk", () => {
    const s = battingStatsFromPAs([pa("sac"), pa("ibb"), pa("out")])!;
    expect(s.sf).toBe(1);
    expect(s.ab).toBe(1);
    expect(s.obp).toBeCloseTo(1 / 3);
    expect(s.bbPct).toBeCloseTo(1 / 3);
  });

  it("uses linear weights for wOBA over AB + BB + HBP + SF", () => {
    const s = battingStatsFromPAs([pa("single"), pa("hr"), pa("bb"), pa("out")])!;
    expect(s.woba).toBeCloseTo((0.89 + 2.1 + 0.69) / 4);
  });

  it("counts both strikeout types and only reports P/PA when pitches were logged", () => {
    const noPitches = battingStatsFromPAs([pa("so"), pa("so_looking")])!;
    expect(noPitches.so).toBe(2);
    expect(noPitches.pPa).toBeUndefined();

    const withPitches = battingStatsFromPAs([
      pa("so", { pitches_seen: 5 }),
      pa("out", { pitches_seen: 3 }),
    ])!;
    expect(withPitches.pPa).toBe(4);
  });

  it("scales OPS+ against the league OPS", () => {
    const s = battingStatsFromPAs([pa("single"), pa("out")], { ...DEFAULT_LEAGUE_CONSTANTS, leagueOps: 0.5 })!;
    // OBP .5 + SLG .5 = 1.0 → 200
    expect(s.opsPlus).toBe(200);
  });
});

describe("lineupAggregateFromBattingStats", () => {
  it("matches a single combined sample, including the OBP denominator", () => {
    const a = [pa("single"), pa("sac_bunt"), pa("bb")];
    const b = [pa("double"), pa("out"), pa("sac_fly")];
    const agg = lineupAggregateFromBattingStats([battingStatsFromPAs(a)!, battingStatsFromPAs(b)!])!;
    const whole = battingStatsFromPAs([...a, ...b])!;
    expect(agg.obp).toBeCloseTo(whole.obp);
    expect(agg.avg).toBeCloseTo(whole.avg);
    expect(agg.slg).toBeCloseTo(whole.slg);
  });
});

describe("fieldingErrorsByPlayerFromPas", () => {
  it("counts multi-fielder errors and the legacy single column", () => {
    const counts = fieldingErrorsByPlayerFromPas([
      pa("reached_on_error", { error_fielder_ids: ["ss", "c"] }),
      pa("single", { error_fielder_id: "ss" }),
      pa("out"),
    ]);
    expect(counts).toEqual({ ss: 2, c: 1 });
  });
});
