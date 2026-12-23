/**
 * Saves every app table from the real database to local JSON files, before a migration.
 *
 *   node scripts/backup-data.mjs
 *
 * Reads with GET requests only (it never writes), using NEXT_PUBLIC_SUPABASE_URL and
 * SUPABASE_SERVICE_ROLE_KEY from .env.local, and writes .backups/<time>/<table>.json plus a
 * manifest with row counts. .backups/ is git-ignored: the files hold real data, keep them local.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { TABLES, fetchTable, readEnv } from "./export-demo-data.mjs";

/** The demo export leaves out user accounts; a backup keeps their roles too. */
const BACKUP_TABLES = [...TABLES.map((t) => ({ name: t.name, orderBy: t.orderBy })), { name: "profiles" },
  // Created by a later migration: skipped when the database does not have it yet.
  { name: "league_constants", orderBy: "club", optional: true },
];

async function main() {
  const appDir = join(dirname(fileURLToPath(import.meta.url)), "..");
  const env = readEnv(join(appDir, ".env.local"));
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local");
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outDir = join(appDir, ".backups", stamp);
  mkdirSync(outDir, { recursive: true });

  const counts = {};
  for (const table of BACKUP_TABLES) {
    let rows;
    try {
      rows = await fetchTable(url, key, table);
    } catch (err) {
      if (!table.optional) throw err;
      console.log(`  ${table.name.padEnd(20)} not in this database yet, skipped`);
      continue;
    }
    writeFileSync(join(outDir, `${table.name}.json`), JSON.stringify(rows, null, 1));
    counts[table.name] = rows.length;
    console.log(`  ${table.name.padEnd(20)} ${rows.length}`);
  }
  writeFileSync(
    join(outDir, "manifest.json"),
    JSON.stringify({ createdAt: new Date().toISOString(), counts }, null, 2)
  );
  console.log(`\nBackup saved to ${outDir}`);
}

main().catch((err) => {
  console.error(`\nBackup failed: ${err.message}`);
  process.exit(1);
});
