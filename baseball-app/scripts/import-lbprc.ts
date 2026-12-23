/**
 * Leones de Ponce importer: Puerto Rico Winter League (LBPRC) games from the MLB Stats API's
 * public play-by-play, saved on the Leones side of the app.
 *
 *   npx tsx scripts/import-lbprc.ts list                 Ponce games this season and their status
 *   npx tsx scripts/import-lbprc.ts preview <gamePk>     what one game would import, checked
 *                                                        against the official box score (no saving)
 *   npx tsx scripts/import-lbprc.ts check-season         the same check for every final game (no saving)
 *   npx tsx scripts/import-lbprc.ts save <gamePk>        import one game into the app (Leones side)
 *   npx tsx scripts/import-lbprc.ts save-season          import every final game not imported yet
 *
 * Saving writes to the database in .env.local (NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY).
 * A game already imported is skipped. If a game fails halfway, it is deleted again, so nothing is
 * left half-imported (players created for it are kept: they are real and get reused).
 *
 * The MLB Stats API is free for personal, non-commercial use. The importer only reads it when you
 * run it, one request per game, and never republishes the raw data.
 */
import { checkImportPlan } from "@/lib/import/checkImportPlan";
import { isFinishedGame, mapMlbGame, type ImportPlan } from "@/lib/import/mapMlbGame";
import type { MlbLiveFeed } from "@/lib/import/mlbFeedTypes";
import { clubById } from "@/lib/clubs";
import { saveImportPlan, type Rest } from "@/lib/import/saveImportPlan";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const API = "https://statsapi.mlb.com/api";
/** LBPRC in the MLB Stats API: winter leagues sport, Roberto Clemente league. */
const SPORT_ID = 17;
const LEAGUE_ID = 133;
const CLUB = "leones" as const;
const OUR_TEAM = clubById(CLUB).name;

const HEADERS = { "User-Agent": "baseball-analytics-importer", Accept: "application/json" };

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`MLB Stats API returned HTTP ${res.status} for ${url}`);
  return (await res.json()) as T;
}

/** Season label = the year the winter season starts (Oct–Feb → Oct's year). */
export function seasonStartYear(today = new Date()): number {
  return today.getMonth() >= 6 ? today.getFullYear() : today.getFullYear() - 1;
}

interface ScheduleGame {
  gamePk: number;
  officialDate: string;
  status: { abstractGameState: string; detailedState: string };
  teams: { home: { team: { name: string } }; away: { team: { name: string } } };
}

export async function ponceSchedule(season = seasonStartYear()): Promise<ScheduleGame[]> {
  const url = `${API}/v1/schedule?sportId=${SPORT_ID}&leagueId=${LEAGUE_ID}&startDate=${season}-10-01&endDate=${season + 1}-02-28`;
  const data = await getJson<{ dates: { games: ScheduleGame[] }[] }>(url);
  return data.dates
    .flatMap((d) => d.games)
    .filter((g) => g.teams.home.team.name === OUR_TEAM || g.teams.away.team.name === OUR_TEAM)
    .sort((a, b) => a.officialDate.localeCompare(b.officialDate) || a.gamePk - b.gamePk);
}

export async function fetchFeed(gamePk: number): Promise<MlbLiveFeed> {
  return getJson<MlbLiveFeed>(`${API}/v1.1/game/${gamePk}/feed/live`);
}

export function planFromFeed(feed: MlbLiveFeed): ImportPlan {
  return mapMlbGame(feed, { club: CLUB, ourTeamName: OUR_TEAM });
}

function printPreview(plan: ImportPlan, feed: MlbLiveFeed): number {
  const g = plan.game;
  const check = checkImportPlan(plan, feed);
  const ours = plan.players.filter((p) => p.opponent_team == null).length;
  console.log(`\n${g.date}  ${g.away_team} ${g.final_score_away} @ ${g.home_team} ${g.final_score_home}  (MLB game ${g.mlb_game_pk})`);
  console.log(`  Leones are ${g.our_side}. Start ${g.game_time ?? "?"} local.`);
  console.log(`  Players: ${plan.players.length} (${ours} Leones, ${plan.players.length - ours} opponent)`);
  console.log(`  Starting lineups: ${plan.lineups.length} slots`);
  console.log(`  Plate appearances: ${plan.pas.length}, steals/caught stealing: ${plan.baserunning.length}`);
  const withSpot = plan.pas.filter((p) => p.hit_coord_x != null).length;
  const withType = plan.pas.filter((p) => p.batted_ball_type != null).length;
  console.log(`  Batted balls with an exact spot: ${withSpot}, with a trajectory: ${withType}`);

  console.log("\n  Linescore (official → app):");
  for (const l of check.linescore) {
    const mark = l.officialRuns === l.appRuns && l.officialHits === l.appHits && l.officialErrors === l.appErrors ? "ok" : "DIFFERENT";
    console.log(
      `    ${l.team.padEnd(26)} R ${l.officialRuns}→${l.appRuns}  H ${l.officialHits}→${l.appHits}  E ${l.officialErrors}→${l.appErrors}  ${mark}`
    );
  }
  console.log(`\n  Box score check: ${check.batterLines} batting lines, ${check.pitcherLines} pitching lines.`);
  if (check.mismatches.length === 0) {
    console.log("  Every stat matches the official box score.");
  } else {
    console.log(`  ${check.mismatches.length} stat(s) differ from the official box score:`);
    for (const m of check.mismatches) console.log(`    ${m.who.padEnd(30)} ${m.stat.padEnd(4)} official ${m.official}, app ${m.app}`);
  }
  if (plan.warnings.length > 0) {
    console.log("\n  Notes:");
    for (const w of plan.warnings) console.log(`    - ${w}`);
  }
  console.log("\n  Not imported: pitch-by-pitch and counts (the league feed has none that are real),");
  console.log("  pitch types and speeds (not in the feed), and contact quality (always \"medium\" in the feed).");
  return check.mismatches.length;
}

// ---------------------------------------------------------------------------------------------
// Saving (service key from .env.local; the user runs this)
// ---------------------------------------------------------------------------------------------

function readEnv(file: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return env;
}

function connect(): Rest {
  const appDir = join(dirname(fileURLToPath(import.meta.url)), "..");
  const env = readEnv(join(appDir, ".env.local"));
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local");
  return async <T,>(method: string, path: string, body?: unknown, prefer?: string): Promise<T> => {
    const res = await fetch(`${url}/rest/v1/${path}`, {
      method,
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        ...(prefer ? { Prefer: prefer } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${path.split("?")[0]} failed (HTTP ${res.status}): ${text.slice(0, 300)}`);
    return (text ? JSON.parse(text) : null) as T;
  };
}

/** Stops early, before writing anything, when the import migrations have not been run. */
async function assertSchemaReady(rest: Rest): Promise<void> {
  try {
    await rest("GET", "games?select=id,club,data_source,mlb_game_pk&limit=1");
    await rest("GET", "players?select=id,club,mlb_person_id&limit=1");
    await rest("GET", "plate_appearances?select=id,hit_coord_x,outs_on_play&limit=1");
  } catch {
    throw new Error(
      "The database is missing the import columns. Run supabase/migrations/20261222_club_scope.sql, " +
        "20261223_import_ready.sql and 20261224_unknown_pa_counts.sql first."
    );
  }
}

async function alreadyImported(rest: Rest, gamePk: number): Promise<string | null> {
  const rows = await rest<{ id: string }[]>("GET", `games?select=id&club=eq.${CLUB}&mlb_game_pk=eq.${gamePk}`);
  return rows[0]?.id ?? null;
}

async function importOne(rest: Rest, gamePk: number): Promise<"saved" | "skipped"> {
  const existing = await alreadyImported(rest, gamePk);
  if (existing) {
    console.log(`${gamePk}: already imported, skipped.`);
    return "skipped";
  }
  const feed = await fetchFeed(gamePk);
  if (!isFinishedGame(feed)) {
    console.log(`${gamePk}: not final (${feed.gameData.status.detailedState}), skipped.`);
    return "skipped";
  }
  const plan = planFromFeed(feed);
  const check = checkImportPlan(plan, feed);
  const { created, moved } = await saveImportPlan(rest, plan, OUR_TEAM);
  const g = plan.game;
  console.log(
    `${gamePk}: saved ${g.date} ${g.away_team} ${g.final_score_away} @ ${g.home_team} ${g.final_score_home} — ` +
      `${plan.pas.length} PAs, ${created} new player(s), ${check.mismatches.length} stat(s) off the official box.`
  );
  for (const m of moved) console.log(`    moved team: ${m}`);
  return "saved";
}

async function main() {
  const [command, arg] = process.argv.slice(2);
  if (command === "list") {
    const games = await ponceSchedule();
    for (const g of games) {
      console.log(`${g.gamePk}  ${g.officialDate}  ${g.teams.away.team.name} @ ${g.teams.home.team.name}  ${g.status.detailedState}`);
    }
    console.log(`\n${games.length} games, ${games.filter((g) => g.status.abstractGameState === "Final").length} final.`);
    return;
  }
  if (command === "preview") {
    const pk = Number(arg);
    if (!Number.isInteger(pk) || pk <= 0) throw new Error("Usage: preview <gamePk>  (see `list` for ids)");
    const feed = await fetchFeed(pk);
    if (!isFinishedGame(feed)) throw new Error(`Game ${pk} is not final yet.`);
    printPreview(planFromFeed(feed), feed);
    return;
  }
  if (command === "check-season") {
    const games = (await ponceSchedule()).filter((g) => g.status.abstractGameState === "Final");
    let clean = 0;
    const tally = new Map<string, number>();
    for (const g of games) {
      const feed = await fetchFeed(g.gamePk);
      await new Promise((r) => setTimeout(r, 500)); // be gentle with the API
      if (!isFinishedGame(feed)) {
        console.log(`${g.gamePk} ${g.officialDate}: skipped (${feed.gameData.status.detailedState})`);
        continue;
      }
      const plan = planFromFeed(feed);
      const check = checkImportPlan(plan, feed);
      const lineOk = check.linescore.every(
        (l) => l.officialRuns === l.appRuns && l.officialHits === l.appHits && l.officialErrors === l.appErrors
      );
      if (lineOk && check.mismatches.length === 0) clean += 1;
      for (const m of check.mismatches) tally.set(m.stat, (tally.get(m.stat) ?? 0) + 1);
      const ls = check.linescore.map((l) => `${l.officialRuns}/${l.officialHits}/${l.officialErrors}→${l.appRuns}/${l.appHits}/${l.appErrors}`).join("  ");
      console.log(
        `${g.gamePk} ${g.officialDate} ${g.teams.away.team.name} @ ${g.teams.home.team.name}: R/H/E ${ls}${lineOk ? "" : " DIFFERENT"}; ${check.mismatches.length} stat diff(s), ${plan.warnings.length} note(s)`
      );
      for (const m of check.mismatches) console.log(`    ${m.who}: ${m.stat} official ${m.official}, app ${m.app}`);
      for (const w of plan.warnings) console.log(`    note: ${w}`);
    }
    console.log(`\n${clean} of ${games.length} games match the official box score exactly.`);
    console.log(`Differences by stat: ${[...tally].map(([k, v]) => `${k} ${v}`).join(", ") || "none"}`);
    return;
  }
  if (command === "save") {
    const pk = Number(arg);
    if (!Number.isInteger(pk) || pk <= 0) throw new Error("Usage: save <gamePk>  (see `list` for ids)");
    const rest = connect();
    await assertSchemaReady(rest);
    await importOne(rest, pk);
    return;
  }
  if (command === "save-season") {
    const rest = connect();
    await assertSchemaReady(rest);
    const games = (await ponceSchedule()).filter((g) => g.status.abstractGameState === "Final");
    let saved = 0;
    for (const g of games) {
      if ((await importOne(rest, g.gamePk)) === "saved") {
        saved += 1;
        await new Promise((r) => setTimeout(r, 500)); // be gentle with the API
      }
    }
    console.log(`\nDone: ${saved} game(s) imported, ${games.length - saved} already there or not final.`);
    return;
  }
  console.log("Commands: list | preview <gamePk> | check-season | save <gamePk> | save-season");
}

main().catch((err) => {
  console.error(`\nImport failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
