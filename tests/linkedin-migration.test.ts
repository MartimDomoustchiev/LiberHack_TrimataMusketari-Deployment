import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * "Done when: deleting the account deletes the import (cascade)" (PARALLEL_PLAN.md DEN-1) depends on how Martin's Day 0
 * migration defines `linkedin_imports`. That migration did not exist when this was written (nothing in supabase/ mentions
 * the table), and the LinkedIn code may not create it. So the check of the REAL migration is SKIPPED until one defines the
 * table, and then it runs by itself against its text. The checker is tested below against example SQL, so it is known to
 * pass a good definition and to catch a bad one. It reads SQL text only: no database is started.
 *
 * What the import code relies on:
 *   - user_id references auth.users or public.profiles with ON DELETE CASCADE (deleting the account deletes the import);
 *   - row level security is on, users may only SELECT their own rows, and there is no write policy for them (writes go
 *     through the service role);
 *   - url may be '' (a PDF import has no address): no CHECK that rejects an empty url. A length cap such as
 *     `check (char_length(url) <= 500)` (the style of this repo) is fine;
 *   - facts and raw are jsonb, url is text, fetched_at is timestamptz.
 */

/** The column list of `create table [if not exists] [public.]linkedin_imports ( ... );`, or null. */
export function tableBody(source: string): string | null {
  const start = /create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?linkedin_imports\s*\(/i.exec(source);
  if (!start) return null;
  let depth = 1;
  for (let i = start.index + start[0].length; i < source.length; i++) {
    if (source[i] === "(") depth++;
    else if (source[i] === ")" && --depth === 0) return source.slice(start.index + start[0].length, i);
  }
  return null;
}

/**
 * A CHECK that would refuse the empty url of a PDF import: "url <> ''", "char_length(url) > 0" (or >= 1), "length(url) > 0",
 * "url like 'https%'" or "url ~ ...". A length CAP ("char_length(url) <= 500") does not match.
 */
const REJECTS_EMPTY_URL = /\burl\s*(?:<>|!=)\s*''|\b(?:char_)?length\s*\(\s*url\s*\)\s*(?:>\s*0|>=\s*1|<>\s*0|!=\s*0)|\burl\s+(?:not\s+)?(?:i?like|similar\s+to)\s*'|\burl\s*!?~\*?\s*'/i;

/** What is wrong with the definition of linkedin_imports in `sql` (an empty list = it fits the import code). */
export function migrationProblems(sql: string): string[] {
  const body = tableBody(sql);
  if (body === null) return ["linkedin_imports is not defined"];
  const column = (name: string) => body.split(/,(?:[ \t]*--[^\r\n]*)?\s*\n/).find((line) => new RegExp(`^\\s*${name}\\b`, "i").test(line)) ?? "";
  const problems: string[] = [];
  if (!/references\s+(?:auth\.users|(?:public\.)?profiles)\s*\(\s*id\s*\)\s+on\s+delete\s+cascade/i.test(column("user_id"))) problems.push("user_id must reference the user ON DELETE CASCADE");
  if (!/\btext\b/i.test(column("url"))) problems.push("url must be text");
  if (!/\bjsonb\b/i.test(column("raw"))) problems.push("raw must be jsonb");
  if (!/\bjsonb\b/i.test(column("facts"))) problems.push("facts must be jsonb");
  if (!/\btimestamptz\b/i.test(column("fetched_at"))) problems.push("fetched_at must be timestamptz");
  if (REJECTS_EMPTY_URL.test(body)) problems.push("url must be allowed to be empty (no CHECK that rejects it)");
  if (!/alter\s+table\s+(?:public\.)?linkedin_imports\s+enable\s+row\s+level\s+security/i.test(sql)) problems.push("row level security must be enabled");
  const policies = [...sql.matchAll(/create\s+policy\s+(?:"[^"]+"|\S+)\s+on\s+(?:public\.)?linkedin_imports\s+(?:as\s+(?:permissive|restrictive)\s+)?for\s+(\w+)([\s\S]*?);/gi)];
  const select = policies.filter((p) => p[1].toLowerCase() === "select");
  if (select.length === 0) problems.push("there must be a SELECT policy for the owner");
  if (select.some((p) => !/auth\.uid\(\)/i.test(p[2]))) problems.push("the SELECT policy must compare with auth.uid()");
  if (policies.some((p) => ["insert", "update", "delete", "all"].includes(p[1].toLowerCase()))) problems.push("users must have no write policy (writes use the service role)");
  return problems;
}

const GOOD = `
create table public.linkedin_imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  url text not null default '',
  raw jsonb not null default '{}'::jsonb,
  facts jsonb not null default '{}'::jsonb,
  fetched_at timestamptz not null default now()
);
alter table public.linkedin_imports enable row level security;
create policy linkedin_imports_select on public.linkedin_imports for select to authenticated
  using (user_id = auth.uid());
`;

describe("the migration checker (against example SQL)", () => {
  it("reads the column list of a table definition, also with nested brackets", () => {
    expect(tableBody(GOOD)).toContain("on delete cascade");
    expect(tableBody(GOOD)).toContain("default now()");
    expect(tableBody("create table other (id int);")).toBeNull();
    expect(tableBody("")).toBeNull();
  });

  it("passes a definition that fits the import code, with auth.users or with profiles", () => {
    expect(migrationProblems(GOOD)).toEqual([]);
    expect(migrationProblems(GOOD.replace("auth.users (id)", "public.profiles (id)"))).toEqual([]);
  });

  it("accepts the repo's own style of length cap on url, a quoted or permissive policy, and a table-level cap", () => {
    expect(migrationProblems(GOOD.replace("url text not null default ''", "url text not null default '' check (char_length(url) <= 500)"))).toEqual([]);
    expect(migrationProblems(GOOD.replace("url text not null default ''", "url text not null default '' check (length(url) <= 500)"))).toEqual([]);
    expect(migrationProblems(GOOD.replace("  fetched_at timestamptz not null default now()\n", "  fetched_at timestamptz not null default now(),\n  constraint linkedin_imports_url_len check (char_length(url) <= 500)\n"))).toEqual([]);
    expect(migrationProblems(GOOD.replace("create policy linkedin_imports_select on public.linkedin_imports for select", 'create policy "Users read own import" on public.linkedin_imports as permissive for select'))).toEqual([]);
    // a policy that writes is still found when it is quoted or restrictive
    expect(migrationProblems(`${GOOD}\ncreate policy "write own" on public.linkedin_imports as restrictive for update to authenticated using (user_id = auth.uid());`)).toEqual([
      "users must have no write policy (writes use the service role)",
    ]);
  });

  it("catches a missing cascade, a restrictive url, missing row level security and a write policy", () => {
    expect(migrationProblems(GOOD.replace(" on delete cascade", ""))).toEqual(["user_id must reference the user ON DELETE CASCADE"]);
    expect(migrationProblems(GOOD.replace(" on delete cascade", " on delete set null"))).toHaveLength(1);
    for (const check of ["check (url like 'https://%')", "check (url <> '')", "check (char_length(url) > 0)", "check (length(url) >= 1)", "check (url ~ '^https')"]) {
      expect(migrationProblems(GOOD.replace("url text not null default ''", `url text not null default '' ${check}`)), check).toEqual(["url must be allowed to be empty (no CHECK that rejects it)"]);
    }
    expect(migrationProblems(GOOD.replace("alter table public.linkedin_imports enable row level security;", ""))).toEqual(["row level security must be enabled"]);
    expect(migrationProblems(`${GOOD}\ncreate policy w on public.linkedin_imports for insert to authenticated with check (user_id = auth.uid());`)).toEqual([
      "users must have no write policy (writes use the service role)",
    ]);
    expect(migrationProblems(GOOD.replace("using (user_id = auth.uid())", "using (true)"))).toEqual(["the SELECT policy must compare with auth.uid()"]);
    expect(migrationProblems(GOOD.replace("facts jsonb not null default '{}'::jsonb", "facts text not null default ''"))).toEqual(["facts must be jsonb"]);
  });

  it("reports a table that is not defined at all", () => {
    expect(migrationProblems("create table something_else (id int);")).toEqual(["linkedin_imports is not defined"]);
  });
});

const dir = new URL("../supabase/migrations/", import.meta.url);
const real = existsSync(dir)
  ? readdirSync(dir)
      .filter((f) => f.endsWith(".sql"))
      .sort()
      .map((f) => readFileSync(new URL(f, dir), "utf8"))
      .join("\n\n")
  : "";

// SKIPPED until a migration in supabase/migrations defines linkedin_imports (not the case when this was written).
describe.skipIf(tableBody(real) === null)("the real linkedin_imports migration (cascade, owner-only read, empty url allowed)", () => {
  it("fits what the import code relies on", () => {
    expect(migrationProblems(real)).toEqual([]);
  });
});
