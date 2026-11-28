import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { normalizeSkill as k } from "@/lib/contracts";
import { fallbackSkeleton, skeletonToRows } from "@/lib/learn/generate";
import type { PathTarget } from "@/lib/learn/types";

// weekly_league() (migration 20261129000053) in in-memory Postgres, with every migration applied in order: v3 exercise XP
// (lesson_attempts.xp) counts for the week like quiz XP does. Same stubs as tests/learn-finish.test.ts.

const target: PathTarget = {
  title: "Frontend developer",
  level: "intern",
  requirements: [{ skill: k("CSS"), label: "CSS", weight: 2, minLevel: 30 }],
};

describe("weekly_league() counts v3 exercise XP", () => {
  const db = new PGlite();
  let me = "";
  let other = "";
  let lesson = "";
  let step = "";

  const league = async (userId: string) => {
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId]);
    await db.exec("set role authenticated");
    try {
      return (await db.query<{ place: number; first_name: string; initials: string; xp: number; is_me: boolean }>("select * from public.weekly_league()")).rows;
    } finally {
      await db.exec("reset role");
      await db.exec("select set_config('request.jwt.claim.sub', '', false)");
    }
  };
  const myXp = async () => (await league(me)).find((row) => row.is_me)?.xp;
  const attempt = (userId: string, xp: number, createdAt = "now()") => db.query(
    `insert into public.lesson_attempts (user_id, lesson_id, results, correct, total, xp, created_at) values ($1, $2, '[]'::jsonb, 1, 1, $3, ${createdAt})`,
    [userId, lesson, xp]);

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
    me = await user("Anna Petrova");
    other = await user("Boris Ivanov");
    const pathId = crypto.randomUUID();
    const rows = skeletonToRows(fallbackSkeleton(target, "en"), { pathId, userId: me, lang: "en" });
    await db.exec("set role service_role");
    await db.query("select public.save_v3_path($1, $2, $3, null, $4::jsonb, $5::jsonb, $6::jsonb)",
      [me, pathId, target.title, JSON.stringify(rows.chapters), JSON.stringify(rows.steps), JSON.stringify(rows.lessons)]);
    await db.exec("reset role");
    lesson = rows.lessons[0].id;
    step = rows.steps[0].id;
  }, 60_000);

  it("starts at zero and keeps the same columns as before: no ids, emails or full names", async () => {
    expect(await myXp()).toBe(0);
    const row = (await league(me))[0];
    expect(Object.keys(row)).toEqual(["place", "first_name", "initials", "xp", "is_me"]);
  });

  it("adds this week's v3 exercise XP", async () => {
    await attempt(me, 15);
    expect(await myXp()).toBe(15);
    await attempt(me, 7);
    expect(await myXp()).toBe(22);
  });

  it("adds it to the quiz game's XP instead of replacing it", async () => {
    const quizLesson = (await db.query<{ id: string }>(
      `insert into public.quiz_lessons (user_id, step_id, lesson_no, lang, questions) values ($1, $2, 1, 'en', '[{"prompt":"x?","options":["a","b"],"answer":0}]') returning id`,
      [me, step])).rows[0].id;
    await db.query("insert into public.quiz_attempts (user_id, lesson_id, correct, total, xp) values ($1, $2, 1, 1, 10)", [me, quizLesson]);
    expect(await myXp()).toBe(32);
  });

  it("counts only this week, and attempts with no XP add nothing", async () => {
    await attempt(me, 100, "now() - interval '14 days'");
    await attempt(me, 0);
    expect(await myXp()).toBe(32);
  });

  it("never counts somebody else's attempts", async () => {
    // an attempt of another user on a lesson that is not theirs cannot exist in real use; a direct insert is enough here
    await attempt(other, 50);
    expect(await myXp()).toBe(32);
    expect((await league(other)).find((row) => row.is_me)?.xp).toBe(50);
  });

  it("stays callable by signed-in users only", async () => {
    await db.exec("set role anon");
    try {
      await expect(db.query("select * from public.weekly_league()")).rejects.toThrow();
    } finally {
      await db.exec("reset role");
    }
  });
});
