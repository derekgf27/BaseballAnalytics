import { describe, expect, it } from "vitest";
import { watchCategory } from "./playersToWatch";

describe("watchCategory", () => {
  it("calls a big drop from an elite level cooling off, not cold", () => {
    expect(watchCategory(1.4, 1.156)).toBe("cooling");
  });

  it("calls a drop to a poor level cold", () => {
    expect(watchCategory(0.85, 0.5)).toBe("cold");
  });

  it("calls a rise to a good level hot", () => {
    expect(watchCategory(0.6, 0.9)).toBe("hot");
  });

  it("calls a rise that is still poor heating up", () => {
    expect(watchCategory(0.3, 0.55)).toBe("heating");
  });
});
