/**
 * League constants for the Leones (Puerto Rico Winter League) from the league's season totals.
 *
 *   npx tsx scripts/league-constants-lbprc.ts preview      compute and print, save nothing
 *   npx tsx scripts/league-constants-lbprc.ts save         compute and store in league_constants
 *
 * Reads the six LBPRC teams' season hitting and pitching totals from the MLB Stats API (two
 * requests) and adds them up: league OPS, wOBA weights and scale, FIP constant, league ERA and
 * runs per PA. Run it again during the season to refresh the numbers.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  leagueConstantsFromTotals,
  leagueConstantsToRow,
  type LeagueBattingTotals,
  type LeaguePitchingTotals,
} from "@/lib/compute/leagueConstants";

const API = "https://statsapi.mlb.com/api";
const SPORT_ID = 17;
const LEAGUE_ID = 133;
const CLUB = "leones";
const HEADERS = { "User-Agent": "baseball-analytics-importer", Accept: "application/json" };

/** Season label = the year the winter season starts (Oct–Feb → Oct's year). */
function seasonStartYear(today = new Date()): number {
  return today.getMonth() >= 6 ? today.getFullYear() : today.getFullYear() - 1;
}

type TeamSplit = { team: { name: string }; stat: Record<string, string | number> };

async function teamTotals(group: "hitting" | "pitching", season: number): Promise<TeamSplit[]> {
  const url = `${API}/v1/teams/stats?season=${season}&sportIds=${SPORT_ID}&leagueIds=${LEAGUE_ID}&group=${group}&stats=season`;
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`MLB Stats API returned HTTP ${res.status} for ${url}`);
  const data = (await res.json()) as { stats: { splits: TeamSplit[] }[] };
  return data.stats[0]?.splits ?? [];
}

function sum<K extends string>(splits: TeamSplit[], keys: readonly K[]): Record<K, number> {
  const out = {} as Record<K, number>;
  for (const k of keys) out[k] = splits.reduce<number>((s, t) => s + Number(t.stat[k] ?? 0), 0);
  return out;
}

const BAT_KEYS = [
  "plateAppearances",
  "atBats",
  "hits",
  "doubles",
  "triples",
  "homeRuns",
  "baseOnBalls",
  "intentionalWalks",
  "hitByPitch",
  "sacFlies",
  "runs",
] as const satisfies readonly (keyof LeagueBattingTotals)[];
const PIT_KEYS = ["outs", "earnedRuns", "homeRuns", "baseOnBalls", "hitBatsmen", "strikeOuts"] as const satisfies readonly (keyof LeaguePitchingTotals)[];

function readEnv(file: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return env;
}

async function main() {
  const command = process.argv[2];
  if (command !== "preview" && command !== "save") {
    console.log("Commands: preview | save");
    process.exit(1);
  }
  const season = seasonStartYear();
  const [hitting, pitching] = await Promise.all([teamTotals("hitting", season), teamTotals("pitching", season)]);
  if (hitting.length === 0 || pitching.length === 0) throw new Error(`No LBPRC team totals for ${season} yet.`);

  const bat = sum(hitting, BAT_KEYS);
  const pit = sum(pitching, PIT_KEYS);
  const games = Math.round(hitting.reduce<number>((s, t) => s + Number(t.stat.gamesPlayed ?? 0), 0) / 2);
  const source = `MLB Stats API LBPRC team totals, ${season}-${String(season + 1).slice(2)} season, ${games} games (${new Date().toISOString().slice(0, 10)})`;
  const c = leagueConstantsFromTotals(bat, pit, source);

  console.log(`${hitting.length} teams, ${games} games, ${bat.plateAppearances} PA, ${(pit.outs / 3).toFixed(1)} IP`);
  console.log(`League OPS ${c.leagueOps.toFixed(3)} · wOBA ${c.leagueWoba?.toFixed(3)} · scale ${c.wobaScale?.toFixed(3)}`);
  console.log(
    `wOBA weights  BB ${c.wobaWeights.bb}  HBP ${c.wobaWeights.hbp}  1B ${c.wobaWeights.single}  2B ${c.wobaWeights.double}  3B ${c.wobaWeights.triple}  HR ${c.wobaWeights.hr}`
  );
  console.log(`League ERA ${c.leagueEra?.toFixed(2)} · FIP constant ${c.fipConstant.toFixed(2)} · runs/PA ${c.runsPerPa?.toFixed(4)}`);
  if (command === "preview") return;

  const appDir = join(dirname(fileURLToPath(import.meta.url)), "..");
  const env = readEnv(join(appDir, ".env.local"));
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local");
  const res = await fetch(`${url}/rest/v1/league_constants?on_conflict=club,season`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify({ ...leagueConstantsToRow(CLUB, season, c), updated_at: new Date().toISOString() }),
  });
  if (!res.ok) throw new Error(`Saving failed (HTTP ${res.status}): ${(await res.text()).slice(0, 300)}`);
  console.log(`Saved league constants for ${CLUB} ${season}.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
