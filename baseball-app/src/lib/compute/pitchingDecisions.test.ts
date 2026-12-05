import { describe, expect, it } from "vitest";
import { suggestPitchingDecisions } from "@/lib/compute/pitchingDecisions";
import type { PlateAppearance } from "@/lib/types";
import { pa, pas } from "@/test/factories";

const game = { id: "g1", starting_pitcher_home_id: "hSP", starting_pitcher_away_id: "aSP" };

/** A clean half-inning: three outs against `pitcher`. */
function quietHalf(inning: number, half: "top" | "bottom", pitcher: string): PlateAppearance[] {
  return pas("out", 3, { inning, inning_half: half, pitcher_id: pitcher });
}

/** One PA that scores `runs` runners. */
function scoring(inning: number, half: "top" | "bottom", pitcher: string, runs: number, extra: Partial<PlateAppearance> = {}) {
  const ids = Array.from({ length: runs }, (_, i) => `r${inning}${half}${i}`);
  return pa("hr", { inning, inning_half: half, pitcher_id: pitcher, runs_scored_player_ids: ids, rbi: runs, ...extra });
}

/** Nine innings with only the given scoring plays; home pitchers per inning via `homeP`, away via `awayP`. */
function game9(plays: PlateAppearance[], homeP: (inning: number) => string, awayP: (inning: number) => string) {
  const list: PlateAppearance[] = [];
  for (let i = 1; i <= 9; i++) {
    list.push(...plays.filter((p) => p.inning === i && p.inning_half === "top"));
    list.push(...quietHalf(i, "top", homeP(i)));
    list.push(...plays.filter((p) => p.inning === i && p.inning_half === "bottom"));
    list.push(...quietHalf(i, "bottom", awayP(i)));
  }
  return list;
}

describe("suggestPitchingDecisions", () => {
  it("gives a complete-game starter the win and the opposing starter the loss", () => {
    const list = game9([scoring(3, "bottom", "aSP", 2)], () => "hSP", () => "aSP");
    expect(suggestPitchingDecisions(game, list, 2, 0, 9)).toEqual({
      winningPitcherId: "hSP",
      losingPitcherId: "aSP",
      savePitcherId: null,
    });
  });

  it("credits a closer with the save when he enters with a lead of 3 or fewer", () => {
    const list = game9(
      [scoring(3, "bottom", "aSP", 2)],
      (i) => (i === 9 ? "hCL" : "hSP"),
      () => "aSP"
    );
    expect(suggestPitchingDecisions(game, list, 2, 0, 9)).toEqual({
      winningPitcherId: "hSP",
      losingPitcherId: "aSP",
      savePitcherId: "hCL",
    });
  });

  it("no save when the closer enters with a big lead", () => {
    const list = game9(
      [scoring(3, "bottom", "aSP", 4), scoring(5, "bottom", "aSP", 2)],
      (i) => (i === 9 ? "hCL" : "hSP"),
      () => "aSP"
    );
    expect(suggestPitchingDecisions(game, list, 6, 0, 9).savePitcherId).toBeNull();
  });

  it("uses the go-ahead run that was never given back, not an earlier lead", () => {
    const list = game9(
      [
        scoring(2, "bottom", "aSP", 1), // home leads 1-0
        scoring(4, "top", "hSP", 2), // away leads 2-1
        scoring(7, "bottom", "aRP", 2), // home leads 3-2 for good
      ],
      (i) => (i >= 7 ? "hRP" : "hSP"),
      (i) => (i >= 6 ? "aRP" : "aSP")
    );
    const s = suggestPitchingDecisions(game, list, 3, 2, 9);
    // Home took the lead for good in the bottom 7th; hRP pitched the top 7th → pitcher of record.
    expect(s.winningPitcherId).toBe("hRP");
    expect(s.losingPitcherId).toBe("aRP");
  });

  it("charges the loss to the pitcher who put the go-ahead runner on (charge map)", () => {
    const goAhead = pa("single", {
      inning: 6,
      inning_half: "bottom",
      pitcher_id: "aRP",
      runs_scored_player_ids: ["runner"],
      rbi: 1,
      runs_scored_charged_pitcher_by_scorer: { runner: "aSP" },
    });
    const list = game9([goAhead], () => "hSP", (i) => (i >= 6 ? "aRP" : "aSP"));
    expect(suggestPitchingDecisions(game, list, 1, 0, 9).losingPitcherId).toBe("aSP");
  });

  it("a starter short of 5 innings loses the win to the most effective reliever", () => {
    const list = game9(
      [scoring(1, "bottom", "aSP", 3)],
      (i) => (i <= 4 ? "hSP" : i <= 8 ? "hLong" : "hCL"),
      () => "aSP"
    );
    const s = suggestPitchingDecisions(game, list, 3, 0, 9);
    expect(s.winningPitcherId).toBe("hLong");
    expect(s.savePitcherId).toBe("hCL");
  });

  it("a 7-inning regulation game only needs 4 innings from the starter", () => {
    const list: PlateAppearance[] = [];
    for (let i = 1; i <= 7; i++) {
      list.push(...quietHalf(i, "top", i <= 4 ? "hSP" : "hRP"));
      if (i === 1) list.push(scoring(1, "bottom", "aSP", 1));
      list.push(...quietHalf(i, "bottom", "aSP"));
    }
    expect(suggestPitchingDecisions(game, list, 1, 0, 7).winningPitcherId).toBe("hSP");
    // Same 4 innings is not enough in 9-inning ball.
    expect(suggestPitchingDecisions(game, list, 1, 0, 9).winningPitcherId).toBe("hRP");
  });

  it("suggests nothing for a tie or an empty log", () => {
    expect(suggestPitchingDecisions(game, [], 3, 1, 9).winningPitcherId).toBeNull();
    expect(suggestPitchingDecisions(game, game9([], () => "hSP", () => "aSP"), 0, 0, 9).winningPitcherId).toBeNull();
  });
});
