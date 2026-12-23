import { describe, expect, it } from "vitest";
import { hasSprayLocation, sprayLocationFromRow } from "./sprayChartFilters";

describe("spray locations", () => {
  it("reads numeric or string coordinates", () => {
    expect(sprayLocationFromRow({ hit_coord_x: "130.50", hit_coord_y: 57, batted_ball_type: "fly_ball" })).toEqual({
      x: 130.5,
      y: 57,
      batted_ball_type: "fly_ball",
    });
  });

  it("drops half a coordinate pair and rows with none", () => {
    expect(sprayLocationFromRow({ hit_coord_x: 120, hit_coord_y: null })).toEqual({ x: null, y: null, batted_ball_type: null });
    expect(sprayLocationFromRow({})).toEqual({ x: null, y: null, batted_ball_type: null });
    expect(hasSprayLocation({ x: null, y: 3 })).toBe(false);
    expect(hasSprayLocation({ x: 1, y: 3 })).toBe(true);
  });
});
