import { clampPitchCountBefore } from "@/lib/compute/pitchSequence";
import type { PitchEvent, PitchEventDraft, PitchTrackerPitch, PlateAppearance } from "@/lib/types";
import { PITCH_EVENT_COLUMNS, PITCH_TRACKER_COLUMNS, PLATE_APPEARANCE_COLUMNS } from "./columns";
import { getSupabase } from "./client";
import { fetchAllRows, fetchAllRowsByIds } from "./paginate";
import { getPlateAppearancesByGame } from "./plateAppearances";

export async function getPitchEventsForPaIds(paIds: string[]): Promise<PitchEvent[]> {
  const supabase = await getSupabase();
  if (!supabase || paIds.length === 0) return [];
  const out = await fetchAllRowsByIds<PitchEvent>(
    paIds,
    (chunk) =>
      supabase.from("pitch_events").select(PITCH_EVENT_COLUMNS).in("pa_id", chunk).order("id"),
    { throwOnError: true }
  );
  out.sort((a, b) => {
    const cmp = a.pa_id.localeCompare(b.pa_id);
    if (cmp !== 0) return cmp;
    return a.pitch_index - b.pitch_index;
  });
  return out;
}

/** Pitch log rows for all PAs in a game (same PA order as {@link getPlateAppearancesByGame}, then pitch_index). */

export async function getPitchEventsForGame(gameId: string): Promise<PitchEvent[]> {
  const pasOrdered = await getPlateAppearancesByGame(gameId);
  if (pasOrdered.length === 0) return [];
  const supabase = await getSupabase();
  if (!supabase) return [];
  const paIds = pasOrdered.map((p) => p.id);
  const paOrder = new Map<string, number>();
  pasOrdered.forEach((p, i) => paOrder.set(p.id, i));
  const rows = await fetchAllRowsByIds<PitchEvent>(
    paIds,
    (chunk) =>
      supabase.from("pitch_events").select(PITCH_EVENT_COLUMNS).in("pa_id", chunk).order("id"),
    { throwOnError: true }
  );
  rows.sort((a, b) => {
    const oa = paOrder.get(a.pa_id) ?? 0;
    const ob = paOrder.get(b.pa_id) ?? 0;
    if (oa !== ob) return oa - ob;
    return a.pitch_index - b.pitch_index;
  });
  return rows;
}

/** All coach pitch-tracker rows linked to PAs in a game (for pitch-type mix on Record). */

export async function getPitchTrackerPitchesForGame(gameId: string): Promise<PitchTrackerPitch[]> {
  const supabase = await getSupabase();
  if (!supabase) return [];
  return fetchAllRows<PitchTrackerPitch>(
    () =>
      supabase
        .from("pitches")
        .select(PITCH_TRACKER_COLUMNS)
        .eq("game_id", gameId)
        .not("at_bat_id", "is", null)
        .order("pitch_number", { ascending: true })
        .order("id"),
    { throwOnError: true }
  );
}

/** Pitch log rows ready to insert (counts clamped to DB bounds), without `pa_id`. */
export function pitchEventInsertRows(rows: PitchEventDraft[]) {
  return rows.map((r) => {
    const { balls, strikes } = clampPitchCountBefore(r.balls_before, r.strikes_before);
    return {
      pitch_index: r.pitch_index,
      balls_before: balls,
      strikes_before: strikes,
      outcome: r.outcome,
      pitch_type: r.pitch_type ?? null,
    };
  });
}

export async function insertPitchEventsForPa(paId: string, rows: PitchEventDraft[]): Promise<void> {
  if (rows.length === 0) return;
  const supabase = await getSupabase();
  if (!supabase) return;
  const payload = pitchEventInsertRows(rows).map((r) => ({ pa_id: paId, ...r }));
  const { error } = await supabase.from("pitch_events").insert(payload);
  if (error) throw new Error(error.message);
}



/** PA fields that follow from its pitch log (see `buildPitchLogForResult`). */
export type PaPitchSummary = Pick<
  PlateAppearance,
  "pitches_seen" | "strikes_thrown" | "first_pitch_strike" | "count_balls" | "count_strikes"
>;

/**
 * Replaces one PA's pitch log and its summary fields (pitches seen, strikes, first-pitch strike,
 * final count). If the new rows cannot be inserted, the old rows are put back.
 */
export async function replacePitchLogForPa(
  paId: string,
  rows: PitchEventDraft[],
  summary: PaPitchSummary
): Promise<{ pa: PlateAppearance; events: PitchEvent[] }> {
  const supabase = await getSupabase();
  if (!supabase) throw new Error("Database not connected.");
  const { data: old, error: readErr } = await supabase
    .from("pitch_events")
    .select("pitch_index, balls_before, strikes_before, outcome, pitch_type")
    .eq("pa_id", paId);
  if (readErr) throw new Error(readErr.message);

  const { error: delErr } = await supabase.from("pitch_events").delete().eq("pa_id", paId);
  if (delErr) throw new Error(delErr.message);

  let events: PitchEvent[] = [];
  if (rows.length > 0) {
    const payload = pitchEventInsertRows(rows).map((r) => ({ pa_id: paId, ...r }));
    const { data, error } = await supabase.from("pitch_events").insert(payload).select(PITCH_EVENT_COLUMNS);
    if (error) {
      if (old && old.length > 0) {
        await supabase.from("pitch_events").insert(old.map((r) => ({ pa_id: paId, ...r })));
      }
      throw new Error(error.message);
    }
    events = ((data ?? []) as PitchEvent[]).sort((a, b) => a.pitch_index - b.pitch_index);
  }

  const { data: pa, error: upErr } = await supabase
    .from("plate_appearances")
    .update(summary)
    .eq("id", paId)
    .select(PLATE_APPEARANCE_COLUMNS)
    .single();
  if (upErr) throw new Error(upErr.message);
  return { pa: pa as PlateAppearance, events };
}
