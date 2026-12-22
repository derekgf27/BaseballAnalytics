import { describe, expect, it } from "vitest";
import type { PAResult, PlateAppearance } from "@/lib/types";
import { batterGameLine, pitcherGameCount } from "./recordGlance";
import { previewAfterPlay } from "./recordRunnerState";

function pa(batter: string, result: PAResult, pitches: number | null = null, strikes: number | null = null): PlateAppearance {
  return {
    batter_id: batter,
    result,
    pitcher_id: "p1",
    pitches_seen: pitches,
    strikes_thrown: strikes,
  } as PlateAppearance;
}

describe("batterGameLine", () => {
  it("is null before the first plate appearance", () => {
    expect(batterGameLine([pa("b2", "single")], "b1")).toBeNull();
    expect(batterGameLine([], null)).toBeNull();
  });

  it("counts hits over at-bats and lists the notable results", () => {
    const pas = [pa("b1", "double"), pa("b1", "so"), pa("b1", "bb"), pa("b1", "out"), pa("b2", "hr")];
    expect(batterGameLine(pas, "b1")).toBe("1-3, 2B, K, BB");
  });
});

describe("pitcherGameCount", () => {
  it("sums pitches and strikes for that pitcher only", () => {
    const pas = [pa("b1", "out", 4, 3), pa("b2", "bb", 5, 1), { ...pa("b3", "so", 3, 3), pitcher_id: "p2" }];
    expect(pitcherGameCount(pas, "p1")).toEqual({ pitches: 9, strikes: 4 });
    expect(pitcherGameCount(pas, null)).toEqual({ pitches: 0, strikes: 0 });
  });
});

describe("previewAfterPlay", () => {
  const base = { batterId: "bat", rbi: 0, scorerIds: [] as string[], outsBefore: 0 };

  it("puts the batter on first and forces runners on a walk", () => {
    expect(
      previewAfterPlay({ ...base, runners: ["r1", null, null], result: "bb", baseStateBefore: "100" })
    ).toEqual({ sideRetired: false, outs: 0, runners: ["bat", "r1", null] });
  });

  it("removes runners who scored", () => {
    expect(
      previewAfterPlay({ ...base, runners: [null, null, "r3"], result: "single", baseStateBefore: "001", scorerIds: ["r3"] })
    ).toEqual({ sideRetired: false, outs: 0, runners: ["bat", null, null] });
  });

  it("ends the half-inning on the third out", () => {
    expect(
      previewAfterPlay({ ...base, runners: ["r1", null, null], result: "out", baseStateBefore: "100", outsBefore: 2 })
    ).toEqual({ sideRetired: true, outs: 3 });
    expect(
      previewAfterPlay({ ...base, runners: ["r1", null, null], result: "gidp", baseStateBefore: "100", outsBefore: 1 })
    ).toEqual({ sideRetired: true, outs: 3 });
  });
});
