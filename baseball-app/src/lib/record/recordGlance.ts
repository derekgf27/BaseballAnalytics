/**
 * One-line summaries for the Record page scoreboard bar: how the batter has done today and the
 * current pitcher's pitch count.
 */
import { RESULT_IS_HIT } from "@/lib/paResultSets";
import type { PAResult, PlateAppearance } from "@/lib/types";

const NOT_AT_BATS = new Set<PAResult>(["bb", "ibb", "hbp", "sac", "sac_fly", "sac_bunt"]);

/** Today's line for a batter, e.g. "1-3, 2B, K, BB"; null before their first plate appearance. */
export function batterGameLine(pas: PlateAppearance[], batterId: string | null): string | null {
  if (!batterId) return null;
  const mine = pas.filter((pa) => pa.batter_id === batterId);
  if (mine.length === 0) return null;
  let ab = 0;
  let h = 0;
  const extras: string[] = [];
  for (const pa of mine) {
    if (!NOT_AT_BATS.has(pa.result)) ab++;
    if (RESULT_IS_HIT.has(pa.result)) h++;
    if (pa.result === "double") extras.push("2B");
    else if (pa.result === "triple") extras.push("3B");
    else if (pa.result === "hr") extras.push("HR");
    else if (pa.result === "so" || pa.result === "so_looking") extras.push("K");
    else if (pa.result === "bb" || pa.result === "ibb") extras.push("BB");
    else if (pa.result === "hbp") extras.push("HBP");
  }
  return [`${h}-${ab}`, ...extras].join(", ");
}

/** Pitches and strikes thrown by a pitcher in this game's saved plate appearances. */
export function pitcherGameCount(
  pas: PlateAppearance[],
  pitcherId: string | null
): { pitches: number; strikes: number } {
  let pitches = 0;
  let strikes = 0;
  if (!pitcherId) return { pitches, strikes };
  for (const pa of pas) {
    if (pa.pitcher_id !== pitcherId) continue;
    pitches += pa.pitches_seen ?? 0;
    strikes += pa.strikes_thrown ?? 0;
  }
  return { pitches, strikes };
}
