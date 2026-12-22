import { describe, expect, it } from "vitest";
import { clubSwitchDestination, parseClubId } from "./clubs";

describe("parseClubId", () => {
  it("keeps known clubs and falls back to the Mets", () => {
    expect(parseClubId("leones")).toBe("leones");
    expect(parseClubId("mets")).toBe("mets");
    expect(parseClubId(undefined)).toBe("mets");
    expect(parseClubId("yankees")).toBe("mets");
  });
});

describe("clubSwitchDestination", () => {
  it("keeps list pages", () => {
    expect(clubSwitchDestination("/analyst")).toBe("/analyst");
    expect(clubSwitchDestination("/analyst/stats")).toBe("/analyst/stats");
    expect(clubSwitchDestination("/analyst/record")).toBe("/analyst/record");
  });

  it("sends detail pages back to their list", () => {
    expect(clubSwitchDestination("/analyst/games/abc/log")).toBe("/analyst/games");
    expect(clubSwitchDestination("/analyst/roster/abc")).toBe("/analyst/roster");
    expect(clubSwitchDestination("/analyst/opponents/Santurce")).toBe("/analyst/opponents");
    expect(clubSwitchDestination("/coach/players/abc")).toBe("/coach/players");
  });

  it("handles an empty path", () => {
    expect(clubSwitchDestination("")).toBe("/");
  });
});
