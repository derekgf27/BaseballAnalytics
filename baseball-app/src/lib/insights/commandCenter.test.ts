import { describe, expect, it } from "vitest";
import { actionTopic, buildActionCenter, buildExecutiveSummary } from "./commandCenter";
import { EMPTY_PITCH_INTEL, type DashboardRecommendation, type KpiCard } from "./dashboard";

const rispDown: KpiCard = {
  metric: "RISP AVG",
  current: ".200",
  previous: ".350",
  diffLabel: "-.150",
  direction: "down",
  positive: false,
};

const rispRec: DashboardRecommendation = {
  id: "rec.risp",
  action: "Focus on contact approach with runners in scoring position",
  reason: "RISP AVG down",
  priority: "high",
};

describe("actionTopic", () => {
  it("groups differently worded actions on the same problem", () => {
    expect(actionTopic("Emphasize contact approach with runners in scoring position")).toBe("risp");
    expect(actionTopic("Improve RISP approach")).toBe("risp");
    expect(actionTopic("Keep Smith in a run-production spot")).toBeNull();
  });
});

describe("buildActionCenter", () => {
  it("does not repeat the summary's next action or its topic", () => {
    const summary = buildExecutiveSummary([rispDown], [rispRec]);
    expect(summary.immediateRecommendation).toBe(rispRec.action);

    const center = buildActionCenter([rispRec], EMPTY_PITCH_INTEL, [], [], [rispDown], summary.immediateRecommendation);
    const all = [...center.offensive, ...center.pitching, ...center.defensive].map((a) => a.action);
    expect(all.some((a) => actionTopic(a) === "risp")).toBe(false);
  });

  it("has no filler actions when there is nothing to act on", () => {
    const center = buildActionCenter([], EMPTY_PITCH_INTEL, [], [], []);
    expect(center).toEqual({ offensive: [], pitching: [], defensive: [] });
  });
});
