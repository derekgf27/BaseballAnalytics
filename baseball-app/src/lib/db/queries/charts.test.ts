import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Player } from "@/lib/types";

type Row = { batter_id: string; pitcher_id: string; result: string; hit_direction: string | null };

const db = vi.hoisted(() => ({ rows: [] as Row[], players: [] as Player[] }));

/** Fake Supabase table that supports the calls the charts queries make. */
vi.mock("./client", () => ({
  getSupabase: async () => ({
    from: () => {
      let rows = db.rows;
      const query = {
        select: () => query,
        order: () => query,
        in: (column: keyof Row, ids: string[]) => {
          rows = rows.filter((r) => ids.includes(String(r[column])));
          return query;
        },
        range: async (from: number, to: number) => ({ data: rows.slice(from, to + 1), error: null }),
      };
      return query;
    },
  }),
}));
vi.mock("./players", () => ({ getPlayers: async () => db.players }));

import { getChartsPagePlateData } from "./charts";

function player(id: string, positions: string[], opponent_team: string | null = null): Player {
  return { id, name: id, positions, opponent_team } as Player;
}

function row(batter_id: string, pitcher_id: string): Row {
  return { batter_id, pitcher_id, result: "single", hit_direction: "pulled" };
}

describe("getChartsPagePlateData", () => {
  beforeEach(() => {
    db.players = [
      player("club-hitter", ["SS"]),
      player("club-pitcher", ["P"]),
      player("opp-hitter", ["CF"], "Rivals"),
      player("opp-pitcher", ["P"], "Rivals"),
    ];
    db.rows = [
      row("club-hitter", "opp-pitcher"),
      row("club-hitter", "opp-pitcher"),
      row("opp-hitter", "club-pitcher"),
    ];
  });

  it("keeps opposing hitters out of the team batting spray", async () => {
    const { sprayData, pitchingSprayData } = await getChartsPagePlateData();
    expect(sprayData.map((r) => r.batter_id)).toEqual(["club-hitter", "club-hitter"]);
    expect(pitchingSprayData.map((r) => r.batter_id)).toEqual(["opp-hitter"]);
  });

  it("never counts more balls in play than plate appearances", async () => {
    const { sprayData, chartPas } = await getChartsPagePlateData();
    expect(sprayData.length).toBeLessThanOrEqual(chartPas.length);
  });

  it("returns no batting spray when the club has no hitters", async () => {
    db.players = db.players.filter((p) => p.id !== "club-hitter");
    const { sprayData } = await getChartsPagePlateData();
    expect(sprayData).toEqual([]);
  });
});
