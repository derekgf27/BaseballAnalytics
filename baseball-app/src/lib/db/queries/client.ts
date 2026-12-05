import { createSupabaseServerClient } from "@/lib/supabase/server";
import { paErrorFielderIds } from "@/lib/record/recordPaFielding";
import type { PlateAppearance } from "@/lib/types";
import { isDemoId } from "../mockData";
import { fetchAllRowsByIds } from "./paginate";

export async function getSupabase() {
  return createSupabaseServerClient();
}

/** Defensive errors charged per player (any PA with charged fielding errors). */
export async function fetchFieldingErrorCountsForPlayers(
  supabase: NonNullable<Awaited<ReturnType<typeof getSupabase>>>,
  playerIds: string[]
): Promise<Record<string, number>> {
  const clean = [...new Set(playerIds.filter((id) => !isDemoId(id)))];
  if (clean.length === 0) return {};
  const cleanSet = new Set(clean);
  type Row = Pick<PlateAppearance, "id" | "error_fielder_id" | "error_fielder_ids">;
  const rows = await fetchAllRowsByIds<Row>(
    clean,
    (chunk) =>
      supabase
        .from("plate_appearances")
        .select("id, error_fielder_id, error_fielder_ids")
        .or(chunk.flatMap((id) => [`error_fielder_id.eq.${id}`, `error_fielder_ids.cs.{${id}}`]).join(","))
        .order("id"),
    { label: "fetchFieldingErrorCountsForPlayers" }
  );
  // A PA can match players in two chunks — count it once.
  const uniqueRows = new Map(rows.map((r) => [r.id, r]));
  const counts: Record<string, number> = {};
  for (const row of uniqueRows.values()) {
    for (const id of paErrorFielderIds(
      row as Pick<PlateAppearance, "error_fielder_id" | "error_fielder_ids">
    )) {
      if (cleanSet.has(id)) counts[id] = (counts[id] ?? 0) + 1;
    }
  }
  return counts;
}
