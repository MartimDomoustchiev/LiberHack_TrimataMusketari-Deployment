import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import type { AttemptResult } from "@/lib/contracts";
import { normalizeSkill as k } from "@/lib/contracts";
import { fallbackSkeleton, skeletonToRows } from "@/lib/learn/generate";
import type { PathTarget } from "@/lib/learn/types";

// finish_v3_exercise() (migration 20261129000052) in in-memory Postgres, with every migration applied in order.
// Same stubs as scripts/rls-test.mjs and tests/learn-save.test.ts.

const target: PathTarget = {
  title: "Frontend developer",
  level: "intern",
  requirements: [{ skill: k("CSS"), label: "CSS", weight: 2, minLevel: 30 }],
};

describe("finish_v3_exercise() in Postgres", () => {
  const db = new PGlite();
  let userA = "";
  let userB = "";
  let rows: ReturnType<typeof skeletonToRows>;

  const asRole = async <T,>(role: "authenticated" | "service_role", sql: string, params: unknown[] = []) => {
    await db.exec(`set role ${role}`);
    try {
      return await db.query<T>(sql, params);
    } finally {
      await db.exec("reset role");
    }
  };
  const finish = (user: string, lesson: string, opts: { first?: number; replay?: number; cap?: number; role?: "service_role" | "authenticated" } = {}) =>
    asRole<{ attempt_id: string; xp: number }>(opts.role ?? "service_role",
      "select * from public.finish_v3_exercise($1, $2, $3::jsonb, $4, $5, $6, $7, $8, $9::jsonb)",
      [user, lesson, JSON.stringify([{ questionId: "q1", chosen: 0, correct: true, concept: "css" }]), 1, 1,
        opts.first ?? 15, opts.replay ?? 7, opts.cap ?? 300, JSON.stringify([{ skill: "css", level: 60, source: "exercise" }])]);
  const one = async <T,>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0];

  beforeAll(async () => {
    await db.exec(`
      create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
      create schema auth;
      create table auth.users (id uuid primary key default gen_random_uuid(), raw_user_meta_data jsonb default '{}'::jsonb, email text, email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema public, auth to authenticated, anon;
      create schema if not exists storage;
      create table if not exists storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table if not exists storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
      alter table storage.objects enable row level security;
      create or replace function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
    `);
    const dir = new URL("../supabase/migrations/", import.meta.url);
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
      await db.exec(readFileSync(new URL(file, dir), "utf8"));
    }
    const user = async (name: string) =>
      (await db.query<{ id: string }>(`insert into auth.users (raw_user_meta_data) values ($1::jsonb) returning id`, [JSON.stringify({ role: "youth", full_name: name })])).rows[0].id;
    userA = await user("Anna");
    userB = await user("Boris");
    const pathId = crypto.randomUUID();
    rows = skeletonToRows(fallbackSkeleton(target, "en"), { pathId, userId: userA, lang: "en" });
    await asRole("service_role", "select public.save_v3_path($1, $2, $3, null, $4::jsonb, $5::jsonb, $6::jsonb)",
      [userA, pathId, target.title, JSON.stringify(rows.chapters), JSON.stringify(rows.steps), JSON.stringify(rows.lessons)]);
  }, 60_000);

  it("saves the attempt, progress and evidence, and gives first-attempt XP then replay XP", async () => {
    const lesson = rows.lessons[0].id;
    const first = (await finish(userA, lesson)).rows[0];
    expect(first.xp).toBe(15);
    expect(await one<{ status: string }>("select status from public.lesson_progress where user_id = $1 and lesson_id = $2", [userA, lesson])).toEqual({ status: "done" });
    expect(await one<{ skill: string; ref_id: string; evidence_source: string }>(
      "select skill, ref_id, evidence_source from public.skill_evidence where user_id = $1 and ref_id = $2", [userA, first.attempt_id]))
      .toEqual({ skill: "css", ref_id: first.attempt_id, evidence_source: "exercise" });

    const replay = (await finish(userA, lesson)).rows[0];
    expect(replay.xp).toBe(7);
    expect((await one<{ c: number }>("select count(*)::int as c from public.lesson_attempts where lesson_id = $1", [lesson])).c).toBe(2);
  });

  it("marks the step done only once every lesson of it has an attempt", async () => {
    const step = rows.steps[0].id;
    const lessons = rows.lessons.filter((l) => l.step_id === step).map((l) => l.id);
    expect(lessons.length).toBeGreaterThan(1);
    const done = async () => (await one<{ done: boolean }>("select done from public.path_steps where id = $1", [step])).done;
    for (const id of lessons.slice(1, -1)) await finish(userA, id); // lesson 0 was finished above
    expect(await done()).toBe(false);
    await finish(userA, lessons.at(-1)!);
    expect(await done()).toBe(true);
  });

  it("applies the daily XP cap to what was already earned today", async () => {
    const earned = (await one<{ s: number }>("select coalesce(sum(xp), 0)::int as s from public.lesson_attempts where user_id = $1", [userA])).s;
    const lesson = rows.lessons.at(-1)!.id; // a replay by now, so the replay value counts
    const capped = (await finish(userA, lesson, { replay: 50, cap: earned + 4 })).rows[0];
    expect(capped.xp).toBe(4);
    const none = (await finish(userA, lesson, { replay: 50, cap: earned + 4 })).rows[0];
    expect(none.xp).toBe(0);
  });

  it("refuses another user's lesson and ordinary signed-in users, saving nothing", async () => {
    const lesson = rows.lessons[1].id;
    const before = (await one<{ c: number }>("select count(*)::int as c from public.lesson_attempts", [])).c;
    await expect(finish(userB, lesson)).rejects.toThrow(/not owned/);
    await expect(finish(userA, lesson, { role: "authenticated" })).rejects.toThrow(/permission denied/);
    expect((await one<{ c: number }>("select count(*)::int as c from public.lesson_attempts", [])).c).toBe(before);
  });

  it("stores written responses, index arrays and partial scores unchanged in JSONB", async () => {
    const results: AttemptResult[] = [
      { questionId: "match", concept: "css", chosen: -1, response: [1, 0, 2], correct: false, score: 1 / 3 },
      { questionId: "task", concept: "css", chosen: -1, response: "  .cards { display: grid; }\n", correct: true, score: 0.75 },
    ];
    const reply = await asRole<{ attempt_id: string }>("service_role",
      "select * from public.finish_v3_exercise($1, $2, $3::jsonb, $4, $5, $6, $7, $8, $9::jsonb)",
      [userA, rows.lessons.at(-1)!.id, JSON.stringify(results), 1, 2, 5, 2, 300, "[]"]);
    expect(await one<{ results: AttemptResult[] }>("select results from public.lesson_attempts where id = $1",
      [reply.rows[0].attempt_id])).toEqual({ results });
  });

});
