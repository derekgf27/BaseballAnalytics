/**
 * Pitch logs added to a plate appearance whose result is already known (imported games): the
 * pitches must lead to that result. A walk needs ball four, a strikeout its third strike (called
 * for looking, swinging for swinging), a ball in play ends "in play", HBP ends "hit by pitch",
 * and nothing can come after the pitch that ended the at-bat.
 */
import {
  clampPitchCountBefore,
  countAfterPitch,
  resultImpliesBattedBallInPlay,
  summarizePitchSequence,
  withInferredTerminalOutcomePitches,
} from "@/lib/compute/pitchSequence";
import { isPitchTrackerPitchType } from "@/lib/pitchTrackerUi";
import type { PAResult, PitchEventDraft, PitchOutcome } from "@/lib/types";

export interface LoggedPitch {
  outcome: PitchOutcome;
  /** Pitch type key (e.g. "fastball"), or null when not identified. */
  pitch_type: string | null;
}

export const LOGGABLE_OUTCOMES: readonly PitchOutcome[] = [
  "ball",
  "called_strike",
  "swinging_strike",
  "foul",
  "in_play",
  "hbp",
];

const isStrikeout = (r: PAResult) => r === "so" || r === "so_looking";
const isWalk = (r: PAResult) => r === "bb" || r === "ibb";
/** "other" (catcher's interference, fielder's choice with no out) can end on any pitch. */
const endsInPlay = (r: PAResult) => resultImpliesBattedBallInPlay(r) || r === "other";

/** Count before each pitch, replayed from 0-0 (balls 0–3, strikes 0–2). */
function withCounts(pitches: readonly LoggedPitch[]): (LoggedPitch & { balls_before: number; strikes_before: number })[] {
  let b = 0;
  let s = 0;
  return pitches.map((p) => {
    const before = clampPitchCountBefore(b, s);
    const next = countAfterPitch(b, s, p.outcome);
    b = next.balls;
    s = next.strikes;
    return { ...p, balls_before: before.balls, strikes_before: before.strikes };
  });
}

/** True when this pitch ends the at-bat (ball four, strike three, in play, hit by pitch). */
function endsAtBat(p: { outcome: PitchOutcome; balls_before: number; strikes_before: number }): boolean {
  if (p.outcome === "in_play" || p.outcome === "hbp") return true;
  if (p.outcome === "ball") return p.balls_before === 3;
  if (p.outcome === "called_strike" || p.outcome === "swinging_strike") return p.strikes_before === 2;
  return false;
}

/** True when the log already holds the pitch that ended the at-bat. */
export function pitchLogIsComplete(pitches: readonly LoggedPitch[]): boolean {
  const rows = withCounts(pitches);
  const last = rows[rows.length - 1];
  return last != null && endsAtBat(last);
}

/** Pitch buttons that can come next without contradicting the result. */
export function allowedNextOutcomes(pitches: readonly LoggedPitch[], result: PAResult): Set<PitchOutcome> {
  const allowed = new Set<PitchOutcome>();
  if (pitchLogIsComplete(pitches)) return allowed;
  let b = 0;
  let s = 0;
  for (const p of pitches) ({ balls: b, strikes: s } = countAfterPitch(b, s, p.outcome));
  if (b < 3 || isWalk(result)) allowed.add("ball");
  allowed.add("foul");
  const putaway = s >= 2;
  if (!putaway || result === "so_looking") allowed.add("called_strike");
  if (!putaway || result === "so") allowed.add("swinging_strike");
  if (endsInPlay(result)) allowed.add("in_play");
  if (result === "hbp") allowed.add("hbp");
  return allowed;
}

export type PitchLogBuild =
  | {
      ok: true;
      rows: PitchEventDraft[];
      /** PA fields that follow from the log (all null when the log is cleared). */
      summary: {
        pitches_seen: number | null;
        strikes_thrown: number | null;
        first_pitch_strike: boolean | null;
        count_balls: number | null;
        count_strikes: number | null;
      };
    }
  | { ok: false; error: string };

const RESULT_WORDS: Partial<Record<PAResult, string>> = {
  so: "a swinging strikeout",
  so_looking: "a called strikeout",
  bb: "a walk",
  ibb: "an intentional walk",
  hbp: "a hit by pitch",
};

/**
 * Turns tapped pitches into pitch log rows for a PA with a known result, or says why they do not
 * fit. The pitch that ends a ball in play, a walk at three balls or an HBP is added when left off.
 * An empty list clears the log.
 */
export function buildPitchLogForResult(pitches: readonly LoggedPitch[], result: PAResult): PitchLogBuild {
  if (pitches.length === 0) {
    return {
      ok: true,
      rows: [],
      summary: { pitches_seen: null, strikes_thrown: null, first_pitch_strike: null, count_balls: null, count_strikes: null },
    };
  }
  for (const p of pitches) {
    if (!LOGGABLE_OUTCOMES.includes(p.outcome)) return { ok: false, error: `Unknown pitch result "${p.outcome}".` };
    if (p.pitch_type != null && !isPitchTrackerPitchType(p.pitch_type)) {
      return { ok: false, error: `Unknown pitch type "${p.pitch_type}".` };
    }
  }
  const inferred = withInferredTerminalOutcomePitches(
    withCounts(pitches).map((p) => ({ outcome: p.outcome, balls_before: p.balls_before, strikes_before: p.strikes_before })),
    result
  );
  const types = [...pitches.map((p) => p.pitch_type), ...Array(inferred.length - pitches.length).fill(null)];
  const rows = withCounts(inferred.map((p, i) => ({ outcome: p.outcome, pitch_type: types[i] ?? null })));

  const endIndex = rows.findIndex(endsAtBat);
  if (endIndex !== -1 && endIndex < rows.length - 1) {
    return { ok: false, error: `Pitch ${endIndex + 1} already ended the at-bat; remove the pitches after it.` };
  }
  const last = rows[rows.length - 1]!;
  const what = RESULT_WORDS[result] ?? "this result";
  if (isStrikeout(result)) {
    const want: PitchOutcome = result === "so_looking" ? "called_strike" : "swinging_strike";
    if (!(last.strikes_before === 2 && (last.outcome === want || last.outcome === "called_strike" || last.outcome === "swinging_strike"))) {
      return { ok: false, error: `The last pitch of ${what} must be strike three.` };
    }
    if (last.outcome !== want) {
      return { ok: false, error: `The official result is ${what}: strike three must be ${want === "called_strike" ? "called" : "swinging"}.` };
    }
  } else if (isWalk(result)) {
    if (!(last.outcome === "ball" && last.balls_before === 3)) return { ok: false, error: `The last pitch of ${what} must be ball four.` };
  } else if (result === "hbp") {
    if (last.outcome !== "hbp") return { ok: false, error: `The last pitch of ${what} must hit the batter.` };
  } else if (resultImpliesBattedBallInPlay(result)) {
    if (last.outcome !== "in_play") return { ok: false, error: "The last pitch of a ball in play must be in play." };
  } else if (result === "other") {
    if (last.outcome === "hbp" || (last.outcome === "ball" && last.balls_before === 3) || (last.strikes_before === 2 && (last.outcome === "called_strike" || last.outcome === "swinging_strike"))) {
      return { ok: false, error: "That last pitch does not fit this result." };
    }
  }

  const summary = summarizePitchSequence(rows);
  return {
    ok: true,
    rows: rows.map((r, i) => ({
      pitch_index: i + 1,
      balls_before: r.balls_before,
      strikes_before: r.strikes_before,
      outcome: r.outcome,
      pitch_type: r.pitch_type,
    })),
    summary: {
      pitches_seen: summary.pitches_seen,
      strikes_thrown: summary.strikes_thrown,
      first_pitch_strike: summary.first_pitch_strike,
      count_balls: Math.min(3, summary.finalBalls),
      count_strikes: Math.min(2, summary.finalStrikes),
    },
  };
}
