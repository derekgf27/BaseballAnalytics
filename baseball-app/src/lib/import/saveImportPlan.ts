/**
 * Writes an import plan through Supabase's REST API (PostgREST): players (found by MLB id or
 * created), the game, both starting lineups, plate appearances one at a time in order, and
 * steals. If anything fails after the game row exists, the game is deleted again (its PAs,
 * lineups and steals go with it), so nothing is left half-imported.
 */
import type { ClubId } from "@/lib/clubs";
import { mlbIdFromPlayerKey, type ImportPlan, type ImportPlayer } from "./mapMlbGame";

/** One REST call: `path` is relative to /rest/v1/. Throws on any HTTP error. */
export type Rest = <T = unknown>(method: string, path: string, body?: unknown, prefer?: string) => Promise<T>;

function playerRow(p: ImportPlayer, club: ClubId) {
  return {
    name: p.name,
    jersey: p.jersey,
    positions: p.positions,
    primary_position: p.primary_position,
    bats: p.bats,
    throws: p.throws,
    height_in: p.height_in,
    weight_lb: p.weight_lb,
    hometown: p.hometown,
    birth_date: p.birth_date,
    opponent_team: p.opponent_team,
    roster_status: "active",
    is_active: true,
    club: club,
    mlb_person_id: p.mlbId,
  };
}

/** App player id for every player in the plan: existing ones by MLB id, the rest created. */
async function resolvePlayers(rest: Rest, plan: ImportPlan, ourTeam: string): Promise<{ ids: Map<number, string>; created: number; moved: string[] }> {
  const mlbIds = plan.players.map((p) => p.mlbId);
  const existing = await rest<{ id: string; mlb_person_id: number; opponent_team: string | null; name: string }[]>(
    "GET",
    `players?select=id,mlb_person_id,opponent_team,name&club=eq.${plan.game.club}&mlb_person_id=in.(${mlbIds.join(",")})`
  );
  const ids = new Map(existing.map((r) => [Number(r.mlb_person_id), r.id]));
  const moved: string[] = [];
  // A player traded since the last import moves to the team he played for in this game.
  for (const p of plan.players) {
    const row = existing.find((r) => Number(r.mlb_person_id) === p.mlbId);
    if (row && (row.opponent_team ?? null) !== p.opponent_team) {
      await rest("PATCH", `players?id=eq.${row.id}`, { opponent_team: p.opponent_team });
      moved.push(`${row.name}: ${row.opponent_team ?? ourTeam} → ${p.opponent_team ?? ourTeam}`);
    }
  }
  const missing = plan.players.filter((p) => !ids.has(p.mlbId));
  if (missing.length > 0) {
    const rows = await rest<{ id: string; mlb_person_id: number }[]>(
      "POST",
      "players?select=id,mlb_person_id",
      missing.map((p) => playerRow(p, plan.game.club)),
      "return=representation"
    );
    for (const r of rows) ids.set(Number(r.mlb_person_id), r.id);
  }
  return { ids, created: missing.length, moved };
}

export async function saveImportPlan(
  rest: Rest,
  plan: ImportPlan,
  ourTeam: string
): Promise<{ gameId: string; created: number; moved: string[] }> {
  const { ids, created, moved } = await resolvePlayers(rest, plan, ourTeam);
  const pid = (key: string | null | undefined): string | null => {
    if (!key) return null;
    const mlb = mlbIdFromPlayerKey(key);
    const id = mlb != null ? ids.get(mlb) : undefined;
    if (!id) throw new Error(`No app player for ${key}`);
    return id;
  };
  const pidList = (keys: string[] | undefined) => (keys ?? []).map((k) => pid(k)!);

  const g = plan.game;
  const [game] = await rest<{ id: string }[]>(
    "POST",
    "games?select=id",
    {
      club: g.club,
      data_source: g.data_source,
      mlb_game_pk: g.mlb_game_pk,
      date: g.date,
      game_time: g.game_time,
      home_team: g.home_team,
      away_team: g.away_team,
      our_side: g.our_side,
      final_score_home: g.final_score_home,
      final_score_away: g.final_score_away,
      starting_pitcher_home_id: pid(g.starting_pitcher_home_id),
      starting_pitcher_away_id: pid(g.starting_pitcher_away_id),
      winning_pitcher_id: pid(g.winning_pitcher_id),
      losing_pitcher_id: pid(g.losing_pitcher_id),
      save_pitcher_id: pid(g.save_pitcher_id),
    },
    "return=representation"
  );
  const gameId = game.id;
  try {
    if (plan.lineups.length > 0) {
      await rest(
        "POST",
        "game_lineups",
        plan.lineups.map((l) => ({ game_id: gameId, side: l.side, slot: l.slot, player_id: pid(l.player_id), position: l.position ?? null }))
      );
    }
    // One at a time, in order: the app orders a game's PAs by when they were saved.
    for (const pa of plan.pas) {
      const { atBatIndex: _atBatIndex, ...row } = pa;
      void _atBatIndex;
      const charged: Record<string, string> = {};
      for (const [scorer, pitcher] of Object.entries(row.runs_scored_charged_pitcher_by_scorer ?? {})) {
        charged[pid(scorer)!] = pid(pitcher)!;
      }
      await rest("POST", "plate_appearances", {
        ...row,
        game_id: gameId,
        batter_id: pid(row.batter_id),
        pitcher_id: pid(row.pitcher_id),
        runs_scored_player_ids: pidList(row.runs_scored_player_ids),
        unearned_runs_scored_player_ids: pidList(row.unearned_runs_scored_player_ids),
        runs_scored_charged_pitcher_by_scorer: charged,
        error_fielder_id: pid(row.error_fielder_id),
        error_fielder_ids: pidList(row.error_fielder_ids),
      });
    }
    if (plan.baserunning.length > 0) {
      await rest(
        "POST",
        "baserunning_events",
        plan.baserunning.map((b) => ({ ...b, game_id: gameId, runner_id: pid(b.runner_id), batter_id: pid(b.batter_id) }))
      );
    }
  } catch (err) {
    await rest("DELETE", `games?id=eq.${gameId}`).catch(() => {});
    throw new Error(`${err instanceof Error ? err.message : String(err)} (the half-saved game was deleted)`);
  }
  return { gameId, created, moved };
}

