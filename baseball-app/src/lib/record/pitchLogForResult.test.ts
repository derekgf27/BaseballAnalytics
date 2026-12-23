import { describe, expect, it } from "vitest";
import type { PitchOutcome } from "@/lib/types";
import { allowedNextOutcomes, buildPitchLogForResult, pitchLogIsComplete, type LoggedPitch } from "./pitchLogForResult";

const P = (...outcomes: PitchOutcome[]): LoggedPitch[] => outcomes.map((outcome) => ({ outcome, pitch_type: null }));

describe("buildPitchLogForResult", () => {
  it("builds counts and the PA summary for a ball in play", () => {
    const res = buildPitchLogForResult(
      [
        { outcome: "ball", pitch_type: "fastball" },
        { outcome: "called_strike", pitch_type: "slider" },
        { outcome: "foul", pitch_type: "fastball" },
        { outcome: "in_play", pitch_type: "changeup" },
      ],
      "single"
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.rows.map((r) => `${r.balls_before}-${r.strikes_before} ${r.outcome} ${r.pitch_type}`)).toEqual([
      "0-0 ball fastball",
      "1-0 called_strike slider",
      "1-1 foul fastball",
      "1-2 in_play changeup",
    ]);
    expect(res.summary).toEqual({ pitches_seen: 4, strikes_thrown: 3, first_pitch_strike: false, count_balls: 1, count_strikes: 2 });
  });

  it("adds the in-play pitch, ball four or HBP when left off", () => {
    const bip = buildPitchLogForResult(P("ball", "foul"), "out");
    expect(bip.ok && bip.rows.at(-1)?.outcome).toBe("in_play");
    const walk = buildPitchLogForResult(P("ball", "ball", "ball"), "bb");
    expect(walk.ok && walk.rows.length).toBe(4);
    const hbp = buildPitchLogForResult(P("called_strike"), "hbp");
    expect(hbp.ok && hbp.rows.at(-1)?.outcome).toBe("hbp");
  });

  it("requires strike three to match the kind of strikeout", () => {
    expect(buildPitchLogForResult(P("swinging_strike", "foul", "called_strike"), "so_looking").ok).toBe(true);
    const wrong = buildPitchLogForResult(P("swinging_strike", "foul", "called_strike"), "so");
    expect(wrong.ok).toBe(false);
    expect(buildPitchLogForResult(P("swinging_strike", "foul"), "so").ok).toBe(false);
  });

  it("rejects pitches after the at-bat ended and logs that contradict the result", () => {
    expect(buildPitchLogForResult(P("ball", "ball", "ball", "ball", "foul"), "bb").ok).toBe(false);
    expect(buildPitchLogForResult(P("ball", "ball"), "bb").ok).toBe(false);
    expect(buildPitchLogForResult(P("in_play"), "so").ok).toBe(false);
    expect(buildPitchLogForResult(P("ball", "ball", "ball", "ball"), "single").ok).toBe(false);
  });

  it("clears the log when no pitches are given", () => {
    const res = buildPitchLogForResult([], "single");
    expect(res.ok && res.rows).toEqual([]);
    expect(res.ok && res.summary.pitches_seen).toBeNull();
  });

  it("rejects unknown pitch types", () => {
    expect(buildPitchLogForResult([{ outcome: "in_play", pitch_type: "knuckler" }], "out").ok).toBe(false);
  });
});

describe("allowedNextOutcomes", () => {
  it("only offers pitches that fit the result", () => {
    expect([...allowedNextOutcomes([], "single")].sort()).toEqual(["ball", "called_strike", "foul", "in_play", "swinging_strike"]);
    expect(allowedNextOutcomes(P("ball", "ball", "ball"), "single").has("ball")).toBe(false);
    expect(allowedNextOutcomes(P("ball", "ball", "ball"), "bb").has("ball")).toBe(true);
    const twoStrikes = allowedNextOutcomes(P("called_strike", "foul"), "so");
    expect(twoStrikes.has("swinging_strike")).toBe(true);
    expect(twoStrikes.has("called_strike")).toBe(false);
    expect(twoStrikes.has("in_play")).toBe(false);
    expect(allowedNextOutcomes([], "hbp").has("hbp")).toBe(true);
  });

  it("offers nothing once the at-bat is over", () => {
    expect(pitchLogIsComplete(P("foul", "in_play"))).toBe(true);
    expect(allowedNextOutcomes(P("foul", "in_play"), "single").size).toBe(0);
  });
});
