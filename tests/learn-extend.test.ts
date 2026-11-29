import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { normalizeSkill } from "@/lib/contracts";
import { mergeGapChapter } from "@/lib/learn/extend";
import { skeletonToRows, type SkeletonRows } from "@/lib/learn/generate";
import type { PathSkeleton, PathTarget, SkeletonStep } from "@/lib/learn/types";

const target: PathTarget = {
  title: "Frontend developer",
  level: "mid",
  requirements: ["React", "CSS", "Git"].map((label) => ({ skill: normalizeSkill(label), label, weight: 2, minLevel: 60 })),
};

function step(title: string, ...labels: string[]): SkeletonStep {
  const concepts = labels.map((label) => ({ tag: label.toLowerCase(), label, skill: normalizeSkill(label) }));
  return { title, description: title, lessons: [{ title, concepts, skills: concepts.map(({ skill }) => skill), sourceIds: ["W1"] }] };
}

function skeleton(...groups: SkeletonStep[][]): PathSkeleton {
  return { chapters: groups.map((steps) => ({ title: "Chapter", goal: "Goal", level: "junior", testOut: true, steps })) };
}

describe("mergeGapChapter", () => {
  it("creates one chapter at the target level, caps steps and puts distinct gap coverage first", () => {
    const both = step("CSS and React", "CSS", "React");
    const git = step("Git history", "Git");
    const repeats = Array.from({ length: 7 }, (_, i) => step(`Basic CSS ${i}`, "CSS"));
    const result = mergeGapChapter(skeleton([step("Unrelated", "Math"), ...repeats.slice(0, 4)], [both, ...repeats.slice(4), git]), target, "en");

    expect(result.chapters).toHaveLength(1);
    expect(result.chapters[0]).toMatchObject({ title: "Gaps for Frontend developer", level: "mid", testOut: false });
    expect(result.chapters[0].steps).toEqual([both, git, ...repeats.slice(0, 4)]);
  });

  it("adds practice for missing gaps and keeps the retained concepts and sources in linked rows", () => {
    const git = step("Git history", "Git");
    const result = mergeGapChapter(skeleton([git, step("Mixed topics", "Math", "Git")]), { ...target, title: "д".repeat(120) }, "bg");
    expect(result.chapters[0].title).toMatch(/^Пропуските за /);
    expect(result.chapters[0].title).toHaveLength(80);

    let id = 0;
    const rows = skeletonToRows(result, { pathId: "path", userId: "user", lang: "bg", newId: () => `row-${++id}` });
    expect(rows.chapters[0]).toMatchObject({ id: "row-1", user_id: "user", path_id: "path", sort_order: 1 });
    expect(rows.steps).toHaveLength(2);
    expect(rows.steps.every((s) => s.chapter_id === rows.chapters[0].id && s.path_id === "path")).toBe(true);
    expect(rows.lessons[0]).toMatchObject({ step_id: rows.steps[0].id, user_id: "user", lang: "bg",
      concepts: git.lessons[0].concepts, source_ids: git.lessons[0].sourceIds });
    expect(rows.lessons.slice(1).every((l) => l.step_id === rows.steps[1].id && l.source_ids.length === 0)).toBe(true);
    expect(new Set(rows.lessons.flatMap((l) => l.concepts.map(({ skill }) => skill)))).toEqual(new Set(["git", "css", "react"]));
  });

  it("keeps coverage for all requirements even if the generated steps repeat the same skill", () => {
    const requirements = Array.from({ length: 12 }, (_, i) => ({ skill: normalizeSkill(`skill-${i}`), label: `Skill ${i}`, weight: 2 as const, minLevel: 50 }));
    const repeats = Array.from({ length: 6 }, () => step("Repeat skill", "skill-0"));
    const result = mergeGapChapter(skeleton(repeats), { ...target, requirements }, "en");
    expect(result.chapters[0].steps).toHaveLength(6);
    expect(result.chapters[0].steps.every((s) => s.lessons.length <= 6)).toBe(true);
    expect(new Set(result.chapters[0].steps.flatMap((s) => s.lessons.flatMap((l) => l.skills)))).toEqual(new Set(requirements.map(({ skill }) => skill)));
  });

  it("keeps the six-step and six-lesson append limits when generation supplies a much bigger path", () => {
    const groups = Array.from({ length: 10 }, (_, ci) => Array.from({ length: 20 }, (_, si) => {
      const candidate = step(`Practice ${ci}.${si}`, "CSS", "Git", "React");
      return { ...candidate, lessons: Array(8).fill(candidate.lessons[0]) };
    }));
    const result = mergeGapChapter(skeleton(...groups), target, "en");
    expect(result.chapters[0].steps.map(({ lessons }) => lessons.length)).toEqual([6, 6, 6, 6, 6, 6]);
  });
});

describe("append_v3_chapter() in Postgres", () => {
  const db = new PGlite();
  let userA: string;
  let userB: string;

  async function asRole<T>(role: "authenticated" | "service_role", sql: string, params: unknown[]) {
    await db.exec(`set role ${role}`);
    try {
      return await db.query<T>(sql, params);
    } finally {
      await db.exec("reset role");
    }
  }

  async function save(userId = userA) {
    const pathId = crypto.randomUUID();
    const original = skeleton([step("First", "React")], [step("Second", "CSS"), step("Third", "Git")], [step("Fourth", "CSS")]);
    const rows = skeletonToRows(original, { pathId, userId, lang: "en" });
    await asRole("service_role", "select public.save_v3_path($1, $2, $3, null, $4::jsonb, $5::jsonb, $6::jsonb)",
      [userId, pathId, target.title, JSON.stringify(rows.chapters), JSON.stringify(rows.steps), JSON.stringify(rows.lessons)]);
    return { pathId, rows };
  }

  function gapRows(pathId: string, userId = userA) {
    return skeletonToRows(skeleton([step("React practice", "React"), step("Git practice", "Git")]), { pathId, userId, lang: "bg" });
  }

  function append(pathId: string, rows: SkeletonRows, userId = userA, role: "authenticated" | "service_role" = "service_role") {
    return asRole<{ id: string }>(role, "select public.append_v3_chapter($1, $2, $3::jsonb, $4::jsonb, $5::jsonb) as id",
      [userId, pathId, JSON.stringify(rows.chapters[0]), JSON.stringify(rows.steps), JSON.stringify(rows.lessons)]);
  }

  async function chapterOrder(pathId: string) {
    return (await db.query<{ id: string; sort_order: number }>(
      "select id, sort_order from public.path_chapters where path_id = $1 order by sort_order", [pathId])).rows;
  }

  async function stepOrder(pathId: string) {
    return (await db.query<{ id: string; position: number; done: boolean }>(
      "select id, position, done from public.path_steps where path_id = $1 order by position", [pathId])).rows;
  }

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
    const user = async (name: string) => (await db.query<{ id: string }>(
      "insert into auth.users (raw_user_meta_data) values ($1::jsonb) returning id",
      [JSON.stringify({ role: "youth", full_name: name })],
    )).rows[0].id;
    userA = await user("Eva");
    userB = await user("Nikola");
  }, 60_000);

  afterAll(() => db.close());

  it("inserts before the entire first unfinished chapter and leaves completed steps intact", async () => {
    const { pathId, rows } = await save();
    const added = gapRows(pathId);
    await db.query("update public.path_steps set done = true where id in ($1, $2)", [rows.steps[0].id, rows.steps[1].id]);
    const result = await append(pathId, added);
    expect(result.rows).toEqual([{ id: added.chapters[0].id }]);
    // Retrying the same RPC does not move rows a second time.
    expect((await append(pathId, added)).rows).toEqual(result.rows);

    const [first, second, third] = rows.chapters.map(({ id }) => id);
    expect(await chapterOrder(pathId)).toEqual([first, added.chapters[0].id, second, third]
      .map((id, i) => ({ id, sort_order: i + 1 })));
    const [s1, s2, s3, s4] = rows.steps.map(({ id }) => id);
    expect(await stepOrder(pathId)).toEqual([s1, ...added.steps.map(({ id }) => id), s2, s3, s4]
      .map((id, i) => ({ id, position: i + 1, done: id === s1 || id === s2 })));

    expect((await db.query("select user_id, concepts, lang, source_ids from public.path_lessons where id = $1", [added.lessons[0].id])).rows)
      .toEqual([{ user_id: userA, concepts: added.lessons[0].concepts, lang: "bg", source_ids: ["W1"] }]);
  });

  it("appends after the last chapter when all steps are done", async () => {
    const { pathId, rows } = await save();
    const added = gapRows(pathId);
    await db.query("update public.path_steps set done = true where path_id = $1", [pathId]);
    await append(pathId, added);
    expect(await chapterOrder(pathId)).toEqual([...rows.chapters, ...added.chapters]
      .map(({ id }, i) => ({ id, sort_order: i + 1 })));
    expect(await stepOrder(pathId)).toEqual([...rows.steps, ...added.steps]
      .map(({ id }, i) => ({ id, position: i + 1, done: i < rows.steps.length })));
  });

  it("skips steps and lessons that reference rows outside the new chapter", async () => {
    const { pathId, rows } = await save();
    const foreign = await save(userB);
    const added = gapRows(pathId);
    const invalidChapter = { ...added.steps[0], chapter_id: rows.chapters[0].id, id: crypto.randomUUID() };
    const invalidPath = { ...added.steps[0], path_id: foreign.pathId, id: crypto.randomUUID() };
    added.steps.push(invalidChapter, invalidPath);
    added.lessons.push(...[rows.steps[0].id, foreign.rows.steps[0].id, invalidChapter.id, invalidPath.id]
      .map((step_id) => ({ ...added.lessons[0], step_id, id: crypto.randomUUID() })));
    await append(pathId, added);
    expect(await stepOrder(pathId)).toHaveLength(rows.steps.length + 2);
    expect((await db.query("select l.id from public.path_lessons l join public.path_steps s on s.id = l.step_id where s.path_id = $1", [pathId])).rows).toHaveLength(rows.lessons.length + 2);
    expect(await stepOrder(foreign.pathId)).toHaveLength(foreign.rows.steps.length);
  });

  it("refuses a different user's path and prevents authenticated callers from invoking the RPC", async () => {
    const { pathId, rows } = await save();
    const added = gapRows(pathId);
    await expect(append(pathId, added, userB)).rejects.toThrow(/path not owned/);
    await expect(append(pathId, added, userA, "authenticated")).rejects.toThrow(/permission denied/);
    expect(await chapterOrder(pathId)).toHaveLength(rows.chapters.length);
    expect(await stepOrder(pathId)).toHaveLength(rows.steps.length);
  });
});
