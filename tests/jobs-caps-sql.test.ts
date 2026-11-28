import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { ApifyRunKind } from "@/lib/jobs/limits";

const dir = new URL("../supabase/migrations/", import.meta.url);
const migration = "20261129000070_v3_apify_caps.sql";
const signature = "public.take_apify_run(uuid, text, int, int, int, boolean)";
type Role = "anon" | "authenticated" | "service_role";
type Decision = { allowed: boolean; starts: number; reason: string | null };

describe("take_apify_run in Postgres", () => {
  const db = new PGlite();
  let userA: string;
  let userB: string;
  let initialKinds: { kind: string }[];

  async function asRole<T>(role: Role, action: () => Promise<T>): Promise<T> {
    await db.exec(`set role ${role}`);
    try {
      return await action();
    } finally {
      await db.exec("reset role");
    }
  }

  async function take(user: string, kind: ApifyRunKind, personal: number, global: number, runs = 1, cached = false) {
    const { rows } = await db.query<Decision>("select * from public.take_apify_run($1, $2, $3, $4, $5, $6)",
      [user, kind, personal, global, runs, cached]);
    return rows[0];
  }

  async function log() {
    const { rows } = await db.query<{ user_id: string; kind: string }>("select user_id, kind from public.apify_run_log");
    return rows;
  }

  async function addUser() {
    const { rows } = await db.query<{ id: string }>("insert into auth.users default values returning id");
    return rows[0].id;
  }

  beforeAll(async () => {
    await db.exec(`
      create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
      create role public_grant_probe nologin;
      create schema auth;
      create table auth.users (id uuid primary key default gen_random_uuid(), raw_user_meta_data jsonb default '{}'::jsonb, email text, email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema public, auth to authenticated, anon;
      create schema storage;
      create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
      alter table storage.objects enable row level security;
      create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
    `);
    for (const file of readdirSync(dir).filter((name) => name.endsWith(".sql")).sort()) {
      if (file === migration) {
        userA = await addUser();
        userB = await addUser();
        await db.query(`insert into public.job_search_runs (user_id, source, keyword, apify_run_id, status)
          values ($1, 'dev.bg', 'developer', 'reused-id', 'done'), ($2, 'dev.bg', 'developer', 'reused-id', 'done')`, [userA, userB]);
        await db.query("insert into public.ai_usage (user_id, route) values ($1, 'linkedin_url'), ($1, 'linkedin_pdf')", [userA]);
        await db.exec("alter default privileges in schema public grant all on tables to public, anon, authenticated");
      }
      await db.exec(readFileSync(new URL(file, dir), "utf8"));
      if (file === migration) {
        await db.exec("alter default privileges in schema public revoke all on tables from public, anon, authenticated");
        initialKinds = (await db.query<{ kind: string }>("select kind from public.apify_run_log order by kind")).rows;
      }
    }
  }, 60_000);

  beforeEach(async () => { await db.exec("delete from public.apify_run_log"); });
  afterAll(async () => { await db.close(); });

  it("carries forward paid runs and search counts, deduplicates reused actors and can be rerun", async () => {
    expect(initialKinds).toEqual([
      { kind: "job-search" }, { kind: "job-search-request" }, { kind: "job-search-request" }, { kind: "linkedin-profile" },
    ]);
    await db.exec(readFileSync(new URL(migration, dir), "utf8"));
    expect(await log()).toEqual([]);
  });

  it("logs one allowed attempt and leaves the log unchanged at the per-user cap", async () => {
    await asRole("service_role", async () => {
      expect(await take(userA, "linkedin-profile", 1, 10)).toEqual({ allowed: true, starts: 1, reason: null });
      expect(await take(userA, "linkedin-profile", 1, 10)).toEqual({ allowed: false, starts: 0, reason: "limit" });
      expect(await log()).toEqual([{ user_id: userA, kind: "linkedin-profile" }]);
    });
  });

  it("shares the global cap across users and actor kinds", async () => {
    await asRole("service_role", async () => {
      expect((await take(userA, "job-link", 1, 1)).allowed).toBe(true);
      expect(await take(userB, "linkedin-profile", 1, 1)).toEqual({ allowed: false, starts: 0, reason: "busy" });
      expect(await log()).toEqual([{ user_id: userA, kind: "job-link" }]);
    });
  });

  it("reserves multiple sites as one search and serves cached results when the shared cap is full", async () => {
    await asRole("service_role", async () => {
      expect(await take(userA, "job-search", 1, 2, 3)).toEqual({ allowed: true, starts: 2, reason: null });
      expect(await take(userA, "job-search", 1, 2, 0, true)).toEqual({ allowed: false, starts: 0, reason: "limit" });
      expect(await take(userB, "job-search", 1, 2, 1)).toEqual({ allowed: false, starts: 0, reason: "busy" });
      expect(await take(userB, "job-search", 1, 2, 1, true)).toEqual({ allowed: true, starts: 0, reason: null });
      expect(await log()).toHaveLength(4); // two search requests and two paid runs
    });
  });

  it("counts the previous 24 hours across midnight", async () => {
    await db.query(`insert into public.apify_run_log (user_id, kind, created_at) values
      ($1, 'job-link', now() - interval '23 hours'), ($2, 'job-link', now() - interval '25 hours')`, [userA, userB]);
    await asRole("service_role", async () => {
      expect((await take(userA, "job-link", 1, 2)).reason).toBe("limit");
      expect((await take(userB, "job-link", 1, 2)).allowed).toBe(true);
    });
  });

  it("enables RLS without policies and removes default grants", async () => {
    const { rows } = await db.query(`select relrowsecurity from pg_class where oid = 'public.apify_run_log'::regclass`);
    expect(rows).toEqual([{ relrowsecurity: true }]);
    expect((await db.query("select policyname from pg_policies where schemaname = 'public' and tablename = 'apify_run_log'")).rows).toEqual([]);
    for (const role of ["anon", "authenticated"] as const) {
      await asRole(role, async () => {
        await expect(take(userA, "job-link", 1, 1)).rejects.toThrow(/permission denied/);
        await expect(log()).rejects.toThrow(/permission denied/);
      });
    }
    const publicGrants = await db.query(`select
      has_table_privilege('public_grant_probe', 'public.apify_run_log', 'SELECT') as can_read,
      has_function_privilege('public_grant_probe', $1, 'EXECUTE') as can_execute`, [signature]);
    expect(publicGrants.rows).toEqual([{ can_read: false, can_execute: false }]);
  });

  it("cascades when the user is deleted", async () => {
    const user = await addUser();
    await asRole("service_role", () => take(user, "job-link", 1, 1));
    expect(await log()).toEqual([{ user_id: user, kind: "job-link" }]);
    await db.query("delete from auth.users where id = $1", [user]);
    expect(await log()).toEqual([]);
  });

  it("rejects a fixed snapshot that could miss the previous lock holder's reservation", async () => {
    await asRole("service_role", async () => {
      await db.exec("begin isolation level repeatable read");
      try {
        await expect(take(userA, "job-link", 1, 1)).rejects.toThrow(/read committed/);
      } finally {
        await db.exec("rollback");
      }
    });
    expect(await log()).toEqual([]);
  });

  it("allows exactly one caller at cap 1, with the shared transaction lock held through the insert", async () => {
    // PGlite queues calls on one connection. Check the function and its actual lock separately.
    const { rows: [{ prosrc }] } = await db.query<{ prosrc: string }>("select prosrc from pg_proc where oid = $1::regprocedure", [signature]);
    expect(prosrc).toMatch(/pg_advisory_xact_lock\([\s\S]+?select count\(\*\)[\s\S]+?insert into public.apify_run_log/i);
    await db.exec(`create function public.assert_apify_lock() returns trigger language plpgsql as $$
      begin
        if not exists (select 1 from pg_locks where locktype = 'advisory' and pid = pg_backend_pid() and granted) then
          raise exception 'Apify insert without the advisory lock';
        end if;
        return new;
      end;
      $$;
      create trigger assert_apify_lock before insert on public.apify_run_log for each row execute function public.assert_apify_lock();`);
    try {
      const answers = await asRole("service_role", () => Promise.all([
        take(userA, "job-link", 1, 1), take(userA, "job-search", 1, 1),
        take(userB, "linkedin-profile", 1, 1), take(userB, "job-link", 1, 1),
      ]));
      expect(answers.filter((answer) => answer.allowed)).toHaveLength(1);
      expect((await log()).filter((row) => row.kind !== "job-search-request")).toHaveLength(1);
    } finally {
      await db.exec("drop trigger assert_apify_lock on public.apify_run_log; drop function public.assert_apify_lock()");
    }
  });
});
