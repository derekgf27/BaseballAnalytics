import { describe, expect, it } from "vitest";
import {
  countOfficialPitchDecisionsFromGames,
  earnedRunsOnPlateAppearance,
  formatInningsPitched,
  outsRecordedAgainstPitcher,
  pitcherChargedForScoredRun,
  pitchingStatsFromPAs,
  runnersOnBaseBeforePaFromState,
  runsAndEarnedCreditedToPitcherFromPa,
} from "@/lib/compute/pitchingStats";
import { REGULATION_INNINGS } from "@/lib/leagueConfig";
import { game, pa, pas } from "@/test/factories";

describe("innings pitched", () => {
  it("formats outs as baseball innings", () => {
    expect(formatInningsPitched(0)).toBe("0");
    expect(formatInningsPitched(3)).toBe("1");
    expect(formatInningsPitched(4)).toBe("1.1");
    expect(formatInningsPitched(20)).toBe("6.2");
  });

  it("credits two outs for a double play and none for reaching base", () => {
    expect(outsRecordedAgainstPitcher("gidp")).toBe(2);
    expect(outsRecordedAgainstPitcher("so_looking")).toBe(1);
    expect(outsRecordedAgainstPitcher("sac_bunt")).toBe(1);
    expect(outsRecordedAgainstPitcher("fielders_choice")).toBe(1);
    expect(outsRecordedAgainstPitcher("single")).toBe(0);
    expect(outsRecordedAgainstPitcher("reached_on_error")).toBe(0);
  });
});

describe("earned vs unearned runs", () => {
  it("excludes scorers listed as unearned", () => {
    const p = pa("double", {
      runs_scored_player_ids: ["r1", "r2", "r3"],
      unearned_runs_scored_player_ids: ["r2"],
    });
    expect(earnedRunsOnPlateAppearance(p)).toBe(2);
  });

  it("charges a scorer to the pitcher in the charge map, else the PA pitcher", () => {
    const p = pa("single", {
      pitcher_id: "reliever",
      runs_scored_player_ids: ["inherited", "own"],
      unearned_runs_scored_player_ids: ["own"],
      runs_scored_charged_pitcher_by_scorer: { inherited: "starter" },
    });
    expect(pitcherChargedForScoredRun(p, "inherited")).toBe("starter");
    expect(pitcherChargedForScoredRun(p, "own")).toBe("reliever");
    expect(runsAndEarnedCreditedToPitcherFromPa(p, "starter")).toEqual({ r: 1, er: 1 });
    expect(runsAndEarnedCreditedToPitcherFromPa(p, "reliever")).toEqual({ r: 1, er: 0 });
  });

  it("counts runners on base from the base state", () => {
    expect(runnersOnBaseBeforePaFromState("000")).toBe(0);
    expect(runnersOnBaseBeforePaFromState("101")).toBe(2);
    expect(runnersOnBaseBeforePaFromState("111")).toBe(3);
  });
});

describe("pitchingStatsFromPAs", () => {
  it("computes IP, ERA (per regulation innings) and WHIP", () => {
    // 9 outs = 3.0 IP; 2 hits, 1 walk; one HR scoring 2 earned runs
    const list = [
      ...pas("out", 6),
      ...pas("so", 3),
      pa("single"),
      pa("bb"),
      pa("hr", { runs_scored_player_ids: ["x", "b1"] }),
    ];
    const s = pitchingStatsFromPAs(list, new Set(["g1"]), new Map())!.overall;
    expect(s.ip).toBeCloseTo(3);
    expect(s.ipDisplay).toBe("3");
    expect(s.h).toBe(2);
    expect(s.hr).toBe(1);
    expect(s.so).toBe(3);
    expect(s.er).toBe(2);
    expect(s.era).toBeCloseTo((REGULATION_INNINGS * 2) / 3);
    expect(s.whip).toBeCloseTo((2 + 1) / 3);
    expect(s.gs).toBe(1);
  });

  it("splits by batter handedness", () => {
    const list = [pa("single", { batter_id: "lefty" }), pa("out", { batter_id: "righty" })];
    const bats = new Map([
      ["lefty", "L" as const],
      ["righty", "R" as const],
    ]);
    const s = pitchingStatsFromPAs(list, new Set(), bats)!;
    expect(s.vsLHB?.h).toBe(1);
    expect(s.vsRHB?.h).toBe(0);
  });

  it("returns null with no PAs and no starts", () => {
    expect(pitchingStatsFromPAs([], new Set(), new Map())).toBeNull();
  });
});

describe("countOfficialPitchDecisionsFromGames", () => {
  it("only counts decisions from finalized games", () => {
    const games = [
      game({ id: "a", final_score_home: 3, final_score_away: 1, winning_pitcher_id: "p1", save_pitcher_id: "p2" }),
      game({ id: "b", final_score_home: 0, final_score_away: 2, losing_pitcher_id: "p1" }),
      game({ id: "c", winning_pitcher_id: "p1" }), // not final
    ];
    expect(countOfficialPitchDecisionsFromGames("p1", games)).toEqual({ wins: 1, losses: 1, saves: 0 });
    expect(countOfficialPitchDecisionsFromGames("p2", games).saves).toBe(1);
    expect(countOfficialPitchDecisionsFromGames(null, games)).toEqual({ wins: 0, losses: 0, saves: 0 });
  });
});
