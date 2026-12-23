"use server";

import { revalidatePath } from "next/cache";
import { requireWritableAnalystAccess } from "@/lib/auth/requireRole";
import { getGame, getPlateAppearanceById, replacePitchLogForPa } from "@/lib/db/queries";
import { buildPitchLogForResult, type LoggedPitch } from "@/lib/record/pitchLogForResult";
import type { PitchEvent, PlateAppearance } from "@/lib/types";

export type SavePaPitchLogResult =
  | { ok: true; pa: PlateAppearance; events: PitchEvent[] }
  | { ok: false; error: string };

/**
 * Saves the pitches watched for one PA of an imported game. The result stays the official one;
 * the pitches must lead to it. An empty list clears the PA's pitch log.
 */
export async function savePaPitchLogAction(
  gameId: string,
  paId: string,
  pitches: LoggedPitch[]
): Promise<SavePaPitchLogResult> {
  await requireWritableAnalystAccess();
  if (!Array.isArray(pitches) || pitches.length > 30) return { ok: false, error: "Invalid pitch list." };
  const clean: LoggedPitch[] = pitches.map((p) => ({
    outcome: p?.outcome,
    pitch_type: typeof p?.pitch_type === "string" && p.pitch_type ? p.pitch_type : null,
  }));

  const game = await getGame(gameId);
  if (!game) return { ok: false, error: "Game not found." };
  if (game.data_source !== "imported") {
    return { ok: false, error: "Pitch logging here is only for imported games; use Record for live games." };
  }
  const pa = await getPlateAppearanceById(paId);
  if (!pa || pa.game_id !== game.id) return { ok: false, error: "Plate appearance not found in this game." };

  const built = buildPitchLogForResult(clean, pa.result);
  if (!built.ok) return { ok: false, error: built.error };

  try {
    const saved = await replacePitchLogForPa(pa.id, built.rows, built.summary);
    revalidatePath(`/analyst/games/${game.id}`, "layout");
    return { ok: true, ...saved };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not save the pitches." };
  }
}
