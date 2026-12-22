/**
 * Copies tracked games from the real database into one SQL file for the public demo.
 *
 *   node scripts/export-demo-data.mjs
 *   node scripts/export-demo-data.mjs --keep "Player Name"   (archived player who is in a game)
 *
 * Reads the source with GET requests only, using NEXT_PUBLIC_SUPABASE_URL and
 * SUPABASE_SERVICE_ROLE_KEY from .env.local. It never connects to the demo: you paste the
 * generated file into the demo project's SQL editor.
 *
 * The generated SQL runs in one transaction and stops, changing nothing, when the target
 * database has user accounts or any baseball data other than the fictional season from
 * supabase/demo-seed.sql. That fictional season is the only thing it ever removes.
 *
 * Not exported: user accounts (profiles), free-text staff notes, and players who are not on a
 * team in the exported games (archived players, test entries, other opponents).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** Parents come before children so foreign keys resolve. */
export const TABLES = [
  { name: "players", blank: ["staff_notes"] },
  { name: "games", blank: ["our_sp_plan_notes"] },
  { name: "plate_appearances", blank: ["notes"] },
  // Nothing references these ids, so the demo can generate its own (keeps the file small).
  { name: "pitch_events", omit: ["id", "created_at"] },
  { name: "pitches", omit: ["id"] },
  { name: "baserunning_events", omit: ["id"] },
  { name: "defensive_events", omit: ["id"], blank: ["notes"] },
  { name: "game_lineups", omit: ["id"] },
  { name: "saved_lineups" },
  { name: "saved_lineup_slots", omit: ["id"] },
  { name: "player_ratings", orderBy: "player_id", blank: ["overridden_by"] },
  { name: "tracked_opponents" },
];

const PAGE_SIZE = 1000;

/** Every row of a table, paged past the 1000-row cap. Throws on any error: never a partial export. */
export async function fetchTable(baseUrl, key, { name, orderBy = "id" }, fetchImpl = fetch) {
  const rows = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const url = `${baseUrl}/rest/v1/${name}?select=*&order=${orderBy}&limit=${PAGE_SIZE}&offset=${offset}`;
    const res = await fetchImpl(url, { method: "GET", headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!res.ok) throw new Error(`Reading ${name} failed with HTTP ${res.status}`);
    const page = await res.json();
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

/** Drop omitted, blanked, and null columns from a row. */
function cleanRow(row, { omit = [], blank = [] }) {
  const skip = new Set([...omit, ...blank]);
  return Object.fromEntries(Object.entries(row).filter(([k, v]) => !skip.has(k) && v !== null));
}

/** Dollar-quote text with a tag that does not occur inside it. */
function dollarQuote(text) {
  let tag = "demo";
  while (text.includes(`$${tag}$`)) tag += "x";
  return `$${tag}$${text}$${tag}$`;
}

function insertStatement(name, rows) {
  if (rows.length === 0) return `-- ${name}: no rows`;
  const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  for (const c of columns) {
    if (!/^[a-z_][a-z0-9_]*$/.test(c)) throw new Error(`Unexpected column name in ${name}: ${c}`);
  }
  const list = columns.map((c) => `"${c}"`).join(", ");
  return `-- ${name}: ${rows.length} rows
insert into public.${name} (${list})
select ${list} from jsonb_populate_recordset(null::public.${name}, ${dollarQuote(JSON.stringify(rows))}::jsonb);`;
}

const teamKey = (name) => (name ?? "").trim().toLowerCase();

/**
 * Keep the club roster and opponents from the exported games. Throws when an exported row still
 * points at a removed player, so nobody is published, or dropped from a box score, unnoticed.
 */
export function keepPlayersInGames(data, keepNames = []) {
  const teams = new Set(data.games.flatMap((g) => [teamKey(g.home_team), teamKey(g.away_team)]));
  const inGames = (team) => !teamKey(team) || teams.has(teamKey(team));
  const isKept = (p) => inGames(p.opponent_team) || keepNames.includes(p.name);
  const removed = data.players.filter((p) => !isKept(p));
  const result = {
    ...data,
    players: data.players.filter(isKept),
    tracked_opponents: data.tracked_opponents.filter((o) => inGames(o.name)),
    player_ratings: data.player_ratings.filter((r) => !removed.some((p) => p.id === r.player_id)),
  };
  const others = JSON.stringify({ ...result, players: [] });
  const stillUsed = removed.filter((p) => others.includes(p.id));
  if (stillUsed.length > 0) {
    throw new Error(`These players are not on a team in the games but are used in them: ${stillUsed.map((p) => p.name).join(", ")}`);
  }
  return { data: result, removed };
}

/** @param {Record<string, object[]>} data rows by table name */
export function buildSql(data) {
  const cleaned = TABLES.map((t) => ({ name: t.name, rows: (data[t.name] ?? []).map((r) => cleanRow(r, t)) }));
  const names = TABLES.map((t) => `'${t.name}'`).join(", ");
  const needed = cleaned.flatMap(({ name, rows }) =>
    [...new Set(rows.flatMap((r) => Object.keys(r)))].map((c) => `('${name}', '${c}')`)
  );
  if (needed.length === 0) throw new Error("The source database returned no rows, so there is nothing to export.");

  return `-- Demo data for 27Outs, generated by scripts/export-demo-data.mjs.
-- Run ONLY in the demo Supabase project's SQL editor.
-- Replaces the fictional season from supabase/demo-seed.sql, if it is there.
-- Stops without changes if the database has user accounts or any other data.

begin;

do $guard$
declare
  t text;
  found_rows boolean;
  missing text;
begin
  if to_regclass('public.profiles') is not null then
    execute 'select exists (select 1 from public.profiles)' into found_rows;
    if found_rows then
      raise exception 'STOPPED: this database has user accounts, so it looks like the real app. Nothing was changed.';
    end if;
  end if;

  foreach t in array array[${names}] loop
    if to_regclass('public.' || t) is null then
      raise exception 'STOPPED: table % is missing. Run supabase/schema.sql in this project first. Nothing was changed.', t;
    end if;
  end loop;

  -- Every other table hangs off these four, and demo-seed.sql gives all of their rows e0010... ids.
  foreach t in array array['players', 'games', 'saved_lineups', 'tracked_opponents'] loop
    execute format('select exists (select 1 from public.%I where id::text not like %L)', t, 'e0010%') into found_rows;
    if found_rows then
      raise exception 'STOPPED: table % already has data that is not the fictional demo season. Nothing was changed.', t;
    end if;
  end loop;

  select string_agg(n.tbl || '.' || n.col, ', ') into missing
  from (values ${needed.join(", ")}) as n(tbl, col)
  where not exists (
    select 1 from information_schema.columns c
    where c.table_schema = 'public' and c.table_name = n.tbl and c.column_name = n.col
  );
  if missing is not null then
    raise exception 'STOPPED: these columns are missing, so apply the newer migrations first: %. Nothing was changed.', missing;
  end if;
end
$guard$;

truncate table ${TABLES.map((t) => `public.${t.name}`).join(", ")};

${cleaned.map(({ name, rows }) => insertStatement(name, rows)).join("\n\n")}

-- Make the demo read-only in the database itself, not just in the interface.
do $lock$
declare
  t text;
  p record;
begin
  foreach t in array array[${names}] loop
    execute format('alter table public.%I enable row level security', t);
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
    execute format('create policy "Demo is read-only" on public.%I for select using (true)', t);
  end loop;
end
$lock$;

commit;

select (select count(*) from public.games) as games,
       (select count(*) from public.players) as players,
       (select count(*) from public.plate_appearances) as plate_appearances,
       (select count(*) from public.pitch_events) as pitches_logged;
`;
}

export function readEnv(file) {
  const env = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return env;
}

async function main() {
  const appDir = join(dirname(fileURLToPath(import.meta.url)), "..");
  const env = readEnv(join(appDir, ".env.local"));
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local");
  }

  console.log(`Reading from ${new URL(url).host} (read only)\n`);
  const source = {};
  for (const table of TABLES) source[table.name] = await fetchTable(url, key, table);
  const keepNames = process.argv.slice(2).filter((_, i, args) => args[i - 1] === "--keep");
  const { data, removed } = keepPlayersInGames(source, keepNames);
  for (const { name } of TABLES) console.log(`  ${name.padEnd(20)} ${data[name].length}`);
  console.log(`\nLeft out ${removed.length} players who are not on a team in these games.`);

  console.log("\nGames that will be public:");
  for (const g of [...data.games].sort((a, b) => a.date.localeCompare(b.date))) {
    const score = g.final_score_away == null ? "not final" : `${g.final_score_away}-${g.final_score_home}`;
    console.log(`  ${g.date}  ${g.away_team} @ ${g.home_team}  (${score})`);
  }

  const outDir = join(appDir, ".demo-export");
  mkdirSync(outDir, { recursive: true });
  const outFile = join(outDir, "demo-data.sql");
  const sql = buildSql(data);
  writeFileSync(outFile, sql);
  console.log(`\nWrote ${outFile} (${Math.round(Buffer.byteLength(sql) / 1024)} KB)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`\nExport failed: ${err.message}`);
    process.exit(1);
  });
}
