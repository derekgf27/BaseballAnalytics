import { describe, expect, it } from "vitest";
import type { Game } from "@/lib/types";
import { opponentLabel, pythagoreanRecord, recentResults, summarizeSeason, upcomingGames } from "./seasonSummary";

function game(id: string, date: string, ourSide: "home" | "away", score?: [home: number, away: number]): Game {
  return {
    id,
    date,
    home_team: ourSide === "home" ? "Us" : "Them",
    away_team: ourSide === "home" ? "Them" : "Us",
    our_side: ourSide,
    final_score_home: score ? score[0] : null,
    final_score_away: score ? score[1] : null,
  };
}

describe("summarizeSeason", () => {
  it("returns empty values with no finished games", () => {
    const s = summarizeSeason([game("a", "2026-04-01", "home")]);
    expect(s).toMatchObject({ wins: 0, losses: 0, ties: 0, decided: 0, runsForPerGame: null, streak: null });
    expect(s.runDifferential).toBe(0);
  });

  it("counts record, runs per game, differential and streak from our side", () => {
    const games = [
      game("1", "2026-04-01", "home", [5, 2]), // W 5-2
      game("2", "2026-04-03", "away", [6, 1]), // L 1-6
      game("3", "2026-04-05", "away", [3, 4]), // W 4-3
      game("4", "2026-04-07", "home", [7, 0]), // W 7-0
      game("5", "2026-04-09", "home"), // not played
    ];
    const s = summarizeSeason(games);
    expect(s).toMatchObject({ wins: 3, losses: 1, ties: 0, decided: 4 });
    expect(s.runsForPerGame).toBeCloseTo((5 + 1 + 4 + 7) / 4);
    expect(s.runsAgainstPerGame).toBeCloseTo((2 + 6 + 3 + 0) / 4);
    expect(s.runDifferential).toBe(17 - 11);
    expect(s.streak).toEqual({ outcome: "W", length: 2 });
    // 17² / (17² + 11²) = 0.705 of 4 games
    expect(s.expected).toEqual({ wins: 3, losses: 1 });
  });

  it("orders by date even when input is shuffled", () => {
    const s = summarizeSeason([game("b", "2026-05-02", "home", [1, 3]), game("a", "2026-05-01", "home", [4, 3])]);
    expect(s.streak).toEqual({ outcome: "L", length: 1 });
  });
});

describe("upcomingGames / recentResults", () => {
  const games = [
    game("past", "2026-04-01", "home", [2, 1]),
    game("old-open", "2026-03-01", "home"),
    game("today", "2026-04-10", "away"),
    game("later", "2026-04-12", "home"),
    game("today-final", "2026-04-10", "home", [0, 1]),
  ];

  it("lists unfinished games from today on, soonest first", () => {
    expect(upcomingGames(games, "2026-04-10").map((g) => g.id)).toEqual(["today", "later"]);
  });

  it("lists finished games newest first", () => {
    expect(recentResults(games, 5).map((g) => [g.game.id, g.outcome])).toEqual([
      ["today-final", "L"],
      ["past", "W"],
    ]);
  });
});

it("labels the opponent from our side", () => {
  expect(opponentLabel(game("x", "2026-04-01", "home"))).toBe("vs Them");
  expect(opponentLabel(game("y", "2026-04-01", "away"))).toBe("@ Them");
});

describe("game date/time formatting", async () => {
  const { formatGameTime, formatShortGameDate } = await import("@/lib/format");
  it("formats calendar days without shifting time zones", () => {
    expect(formatShortGameDate("2026-12-12")).toBe("Sat, Dec 12");
    expect(formatShortGameDate("2026-01-01")).toBe("Thu, Jan 1");
  });
  it("formats game times in 12-hour clock", () => {
    expect(formatGameTime("19:05:00")).toBe("7:05 PM");
    expect(formatGameTime("00:30")).toBe("12:30 AM");
    expect(formatGameTime("12:00:00")).toBe("12:00 PM");
    expect(formatGameTime(null)).toBeNull();
    expect(formatGameTime("bad")).toBeNull();
  });
});

describe("pythagoreanRecord", () => {
  it("splits games by runs scored and allowed", () => {
    expect(pythagoreanRecord(10, 10, 4)).toEqual({ wins: 2, losses: 2 });
    expect(pythagoreanRecord(30, 10, 10)).toEqual({ wins: 9, losses: 1 });
  });

  it("can disagree with the actual record", () => {
    // Won 2, lost 2, but outscored opponents 25-12: should have won about 3.
    expect(pythagoreanRecord(25, 12, 4)).toEqual({ wins: 3, losses: 1 });
  });

  it("returns null with no games or no runs", () => {
    expect(pythagoreanRecord(0, 0, 3)).toBeNull();
    expect(pythagoreanRecord(5, 2, 0)).toBeNull();
  });
});
