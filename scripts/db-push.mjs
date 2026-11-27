// Applies supabase/migrations/*.sql that the hosted project has not run yet.
//
//   npm run db:push            apply pending migrations
//   npm run db:push -- --dry   only list what would run
//
// Needs SUPABASE_ACCESS_TOKEN (personal access token, supabase.com/dashboard/account/tokens)
// and NEXT_PUBLIC_SUPABASE_URL in .env. Applied versions are recorded in
// supabase_migrations.schema_migrations, the same table the Supabase CLI uses.
//
// Migrations up to BASELINE were already run by hand in the SQL editor before this script
// existed. They are recorded as applied the first time the table is created, and never re-run.

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const BASELINE = "20261126000008";
const dry = process.argv.includes("--dry");
const token = process.env.SUPABASE_ACCESS_TOKEN;
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;

if (!token) fail("SUPABASE_ACCESS_TOKEN is not set in .env");
if (!url) fail("NEXT_PUBLIC_SUPABASE_URL is not set in .env");
const ref = new URL(url).hostname.split(".")[0];

async function query(sql) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: sql }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 800)}`);
  return text ? JSON.parse(text) : [];
}

function fail(msg) {
  console.error(`db:push: ${msg}`);
  process.exit(1);
}

const dir = path.join(process.cwd(), "supabase", "migrations");
const files = (await readdir(dir)).filter((f) => /^\d+_.+\.sql$/.test(f)).sort();

const [{ exists }] = await query(`select to_regclass('supabase_migrations.schema_migrations') is not null as exists`);
if (!exists) {
  const baseline = files.filter((f) => f.slice(0, 14) <= BASELINE);
  const rows = baseline.map((f) => `('${f.slice(0, 14)}', '${f.replace(/\.sql$/, "").replace(/'/g, "''")}')`).join(",\n    ");
  await query(`
    create schema if not exists supabase_migrations;
    create table supabase_migrations.schema_migrations (version text primary key, statements text[], name text);
    insert into supabase_migrations.schema_migrations (version, name) values
    ${rows};`);
  console.log(`created migration table; marked ${baseline.length} earlier migrations as already applied`);
}

const applied = new Set((await query(`select version from supabase_migrations.schema_migrations`)).map((r) => r.version));
const pending = files.filter((f) => !applied.has(f.slice(0, 14)));

if (pending.length === 0) {
  console.log("db:push: nothing to apply, the project is up to date");
  process.exit(0);
}
console.log(`db:push: ${pending.length} pending: ${pending.join(", ")}`);
if (dry) process.exit(0);

for (const file of pending) {
  const version = file.slice(0, 14);
  const name = file.replace(/\.sql$/, "");
  const sql = await readFile(path.join(dir, file), "utf8");
  // one transaction per file: if any statement fails, nothing from that file is kept
  const wrapped = `begin;\n${sql}\n;\ninsert into supabase_migrations.schema_migrations (version, name) values ('${version}', '${name.replace(/'/g, "''")}');\ncommit;`;
  try {
    await query(wrapped);
    console.log(`  applied ${file}`);
  } catch (err) {
    // the connection can drop after the server already committed: look before reporting a failure
    await new Promise((r) => setTimeout(r, 4000));
    try {
      const done = await query(`select 1 as ok from supabase_migrations.schema_migrations where version = '${version}'`);
      if (done.length > 0) {
        console.log(`  applied ${file} (the connection dropped, but the migration is recorded)`);
        continue;
      }
    } catch {
      // fall through to the failure message
    }
    fail(`${file} failed and was rolled back. ${err.message}`);
  }
}
console.log("db:push: done");
