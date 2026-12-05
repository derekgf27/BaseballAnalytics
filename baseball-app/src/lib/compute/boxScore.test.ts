import { describe, expect, it } from "vitest";
import {
  awayInningCell,
  boxScoreInningColumnCount,
  homeInningCell,
  inferLiveLinescoreFromPAs,
  runsOnPaForLinescore,
  sumRunsBottomInning,
  sumRunsTopInning,
  totalRunsTop,
} from "@/lib/compute/boxScore";
import { REGULATION_INNINGS } from "@/lib/leagueConfig";
import { pa } from "@/test/factories";

describe("linescore runs", () => {
  it("uses scorer ids, falling back to RBI when ids are missing", () => {
    expect(runsOnPaForLinescore(pa("hr", { runs_scored_player_ids: ["a", "b"], rbi: 2 }))).toBe(2);
    expect(runsOnPaForLinescore(pa("single", { runs_scored_player_ids: [], rbi: 1 }))).toBe(1);
    expect(runsOnPaForLinescore(pa("out", { rbi: 0 }))).toBe(0);
  });

  it("sums by inning and half, ignoring PAs without a half", () => {
    const list = [
      pa("hr", { inning: 1, inning_half: "top", runs_scored_player_ids: ["a"] }),
      pa("single", { inning: 1, inning_half: "bottom", rbi: 2 }),
      pa("double", { inning: 2, inning_half: "top", runs_scored_player_ids: ["b", "c"] }),
      pa("hr", { inning: 2, inning_half: null as unknown as "top", runs_scored_player_ids: ["z"] }),
    ];
    expect(sumRunsTopInning(list, 1)).toBe(1);
    expect(sumRunsBottomInning(list, 1)).toBe(2);
    expect(totalRunsTop(list)).toBe(3);
  });
});

describe("linescore columns and cells", () => {
  it("shows at least regulation innings and extends for extras", () => {
    expect(boxScoreInningColumnCount([], 1)).toBe(REGULATION_INNINGS);
    expect(boxScoreInningColumnCount([pa("out", { inning: REGULATION_INNINGS + 2 })], 1)).toBe(
      REGULATION_INNINGS + 2
    );
  });

  it("hides cells that have not been reached", () => {
    const list = [pa("out", { inning: 1, inning_half: "top" })];
    expect(awayInningCell(list, 1, 1)).toBe(0);
    expect(awayInningCell(list, 2, 1)).toBeNull();
    expect(homeInningCell(list, 1, 1, "top")).toBeNull();
    expect(homeInningCell(list, 1, 1, "bottom")).toBe(0);
  });

  it("infers the live half from the most recent PA", () => {
    expect(inferLiveLinescoreFromPAs([])).toEqual({ liveInning: 1, liveHalf: "top" });
    expect(
      inferLiveLinescoreFromPAs([
        pa("out", { inning: 3, inning_half: "top" }),
        pa("out", { inning: 3, inning_half: "bottom" }),
      ])
    ).toEqual({ liveInning: 4, liveHalf: "top" });
  });
});
