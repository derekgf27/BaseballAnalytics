import { describe, expect, it } from "vitest";
import { shiftIsoDate, teamTodayIsoDate, teamTodayYearMonth, TEAM_TIME_ZONE } from "@/lib/teamDate";

describe("teamDate", () => {
  it("defaults to America/New_York", () => {
    expect(TEAM_TIME_ZONE).toBe("America/New_York");
  });

  it("keeps the team's date in the evening even when UTC has rolled over", () => {
    // 11:30 PM in New York on May 1 = 03:30 UTC on May 2.
    const lateEvening = new Date("2026-05-02T03:30:00Z");
    expect(teamTodayIsoDate(lateEvening)).toBe("2026-05-01");
    expect(teamTodayYearMonth(lateEvening)).toEqual({ year: 2026, month: 4 });
  });

  it("shifts dates across month and year boundaries", () => {
    expect(shiftIsoDate("2026-03-01", -1)).toBe("2026-02-28");
    expect(shiftIsoDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftIsoDate("2024-02-28", 1)).toBe("2024-02-29");
  });
});
