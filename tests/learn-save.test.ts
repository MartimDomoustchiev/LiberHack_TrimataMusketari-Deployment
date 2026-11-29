import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { normalizeSkill as k } from "@/lib/contracts";
import { fallbackSkeleton, skeletonToRows } from "@/lib/learn/generate";
import { isNotReady, savePathRows, type RpcClient } from "@/lib/learn/save";
import { sanitizeSkeleton, type RawSkeleton } from "@/lib/learn/skeleton";
import { levelsFromEvidence, targetFromJobRow } from "@/lib/learn/target";
import type { PathTarget } from "@/lib/learn/types";

const target: PathTarget = {
  title: "Frontend developer",
  level: "junior",
  requirements: [{ skill: k("CSS"), label: "CSS", weight: 2, minLevel: 40 }, { skill: k("React"), label: "React", weight: 3, minLevel: 60 }],
};

function rawPath(chapters: number, steps: number, lessons: number): RawSkeleton {
  return { chapters: Array.from({ length: chapters }, (_, ci) => ({
    title: `Chapter ${ci + 1}`, goal: "Practise real work", level: ci < 4 ? "intern" : "junior",
    steps: Array.from({ length: steps }, (_, si) => ({
      title: `Step ${si + 1}`, description: "Practise a skill",
      lessons: Array.from({ length: lessons }, (_, li) => ({
        title: `Task ${ci + 1}.${si + 1}.${li + 1}`, concepts: [], skills: ["CSS"], sourceIds: [],
      })),
    })),
  })) };
}

describe("targetFromJobRow", () => {
  it("normalizes, dedupes and clamps requirements, and skips malformed ones", () => {
    const t = targetFromJobRow({
      title: "  Junior React developer ",
      job_level: "junior",
      requirements: [
        { skill: "ReactJS", label: "React", weight: 3, minLevel: 60 },
        { skill: "react", label: "React again", weight: 1, minLevel: 10 },
        { skill: "CSS", weight: 9, minLevel: 140 },
        { skill: 42 },
        "nonsense",
        { skill: "Git", weight: 0.4, minLevel: -5 },
      ],
    });
    expect(t).toEqual({
      title: "Junior React developer",
      level: "junior",
      requirements: [
        { skill: "react", label: "React", weight: 3, minLevel: 60 },
        { skill: "css", label: "CSS", weight: 3, minLevel: 100 },
        { skill: "git", label: "Git", weight: 1, minLevel: 0 },
      ],
    });
  });

  it("treats an unknown level as junior and rejects rows without a usable title", () => {
    expect(targetFromJobRow({ title: "Nurse", job_level: "boss", requirements: null })).toEqual({ title: "Nurse", level: "junior", requirements: [] });
    expect(targetFromJobRow({ title: " ", job_level: "junior", requirements: [] })).toBeNull();
    expect(targetFromJobRow(null)).toBeNull();
  });
});

describe("levelsFromEvidence", () => {
  it("keeps the highest level per normalized skill and skips bad rows", () => {
    const levels = levelsFromEvidence([
      { skill: "ReactJS", skill_level: 50, evidence_source: "linkedin", ref_id: null },
      { skill: "react", skill_level: "60", evidence_source: "exercise", ref_id: "a1" }, // numeric columns can arrive as strings
      { skill: "css", skill_level: 35, evidence_source: "lesson", ref_id: null },
      { skill: "git", skill_level: 99, evidence_source: "hearsay", ref_id: null },
      { skill: "vue", skill_level: Number.NaN, evidence_source: "lesson", ref_id: null },
    ]);
    expect([...levels.entries()]).toEqual([["react", 60], ["css", 35]]);
    expect(levelsFromEvidence(null).size).toBe(0);
  });
});

describe("savePathRows", () => {
  const rows = skeletonToRows(fallbackSkeleton(target, "bg"), { pathId: "p1", userId: "u1", lang: "bg" });

  it("calls save_v3_path with the user, path and rows", async () => {
    const rpc = vi.fn(async () => ({ error: null }));
    const result = await savePathRows({ rpc } as RpcClient, { userId: "u1", pathId: "p1", dream: "Frontend developer", targetJobId: null, rows });
    expect(result).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("save_v3_path", expect.objectContaining({ p_user: "u1", p_path_id: "p1", p_target_job: null, p_lessons: rows.lessons }));
  });

  it("reports 'not ready' before the migration runs and 'failed' for other errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (const code of ["PGRST202", "42883", "PGRST205", "42P01"]) {
      expect(isNotReady(code)).toBe(true);
      const result = await savePathRows({ rpc: async () => ({ error: { code } }) }, { userId: "u1", pathId: "p1", dream: "x", targetJobId: null, rows });
      expect(result).toEqual({ ok: false, reason: "not_ready" });
    }
    const failed = await savePathRows({ rpc: async () => ({ error: { code: "23505", message: "duplicate" } }) }, { userId: "u1", pathId: "p1", dream: "x", targetJobId: null, rows });
    expect(failed).toEqual({ ok: false, reason: "failed" });
    vi.restoreAllMocks();
  });
});

// ---------------------------------------------------------------- the SQL function, in in-memory Postgres
// Same setup as scripts/rls-test.mjs: Supabase's auth schema, roles and storage are stubbed; every migration runs in order.

describe("save_v3_path() in Postgres", () => {
  const db = new PGlite();
  let userA = "";
  let userB = "";
  let job = "";

  const asRole = async <T,>(role: "authenticated" | "service_role", sql: string, params: unknown[] = []) => {
    await db.exec(`set role ${role}`);
    try {
      return await db.query<T>(sql, params);
    } finally {
      await db.exec("reset role");
    }
  };
  const save = (user: string, pathId: string, rows: ReturnType<typeof skeletonToRows>, role: "service_role" | "authenticated" = "service_role", targetJob: string | null = null) =>
    asRole(role, "select public.save_v3_path($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb) as id",
      [user, pathId, "Frontend developer", targetJob, JSON.stringify(rows.chapters), JSON.stringify(rows.steps), JSON.stringify(rows.lessons)]);
  const count = async (sql: string, params: unknown[] = []) => (await db.query<{ c: number }>(`select count(*)::int as c ${sql}`, params)).rows[0].c;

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
    job = (await db.query<{ id: string }>(`insert into public.job_profiles (job_source, title, job_level) values ('role', 'Frontend developer', 'junior') returning id`)).rows[0].id;
  }, 60_000);

  it("saves the path, chapters, steps and lessons in one call", async () => {
    const pathId = crypto.randomUUID();
    const rows = skeletonToRows(fallbackSkeleton(target, "bg"), { pathId, userId: userA, lang: "bg" });
    rows.lessons[0].source_ids = ["W2037272049", "T12799"];

    const r = await save(userA, pathId, rows, "service_role", job);
    expect(r.rows[0]).toEqual({ id: pathId });
    expect(await count("from public.paths where user_id = $1 and target_job_id = $2", [userA, job])).toBe(1);
    expect(await count("from public.path_chapters where path_id = $1", [pathId])).toBe(rows.chapters.length);
    expect(await count("from public.path_steps where path_id = $1 and chapter_id is not null", [pathId])).toBe(rows.steps.length);
    expect(await count("from public.path_lessons where user_id = $1", [userA])).toBe(rows.lessons.length);

    const lesson = (await db.query<{ source_ids: string[]; concepts: { skill: string }[]; lang: string; lesson_content: unknown }>(
      "select source_ids, concepts, lang, lesson_content from public.path_lessons where id = $1", [rows.lessons[0].id])).rows[0];
    expect(lesson.source_ids).toEqual(["W2037272049", "T12799"]);
    expect(lesson.concepts[0].skill).toBe(rows.lessons[0].concepts[0].skill);
    expect(lesson.lang).toBe("bg");
    expect(lesson.lesson_content).toBeNull();
  });

  it("saves 300 lessons across chapters that share levels, with intact ordering and links", async () => {
    const pathId = crypto.randomUUID();
    const skeleton = sanitizeSkeleton(rawPath(10, 5, 6), { topics: [], works: [] }, target);
    const rows = skeletonToRows(skeleton, { pathId, userId: userA, lang: "en" });
    expect(rows.lessons).toHaveLength(300);
    await save(userA, pathId, rows);

    expect(await count("from public.path_chapters where path_id = $1 and job_level = 'intern'", [pathId])).toBe(4);
    expect(await count("from public.path_chapters where path_id = $1 and job_level = 'junior'", [pathId])).toBe(6);
    expect(await count("from public.path_steps where path_id = $1", [pathId])).toBe(50);
    expect(await count("from public.path_lessons l join public.path_steps s on s.id = l.step_id where s.path_id = $1", [pathId])).toBe(300);
    const { rows: last } = await db.query(
      `select c.sort_order as chapter, s.position, l.sort_order as lesson, l.title
       from public.path_lessons l join public.path_steps s on s.id = l.step_id
       join public.path_chapters c on c.id = s.chapter_id where s.path_id = $1
       order by s.position desc, l.sort_order desc limit 1`, [pathId],
    );
    expect(last).toEqual([{ chapter: 10, position: 50, lesson: 6, title: "Task 10.5.6" }]);
  });

  it("lets only 300 lessons reach the save RPC when the raw model path exceeds the ceiling", async () => {
    const pathId = crypto.randomUUID();
    const raw = rawPath(13, 9, 5);
    raw.chapters[0].steps[0].lessons.pop(); // Make the ceiling land inside a step.
    const skeleton = sanitizeSkeleton(raw, { topics: [], works: [] }, target);
    const rows = skeletonToRows(skeleton, { pathId, userId: userA, lang: "bg" });
    expect(rows.lessons).toHaveLength(300);
    expect(rows.lessons.at(-1)?.title).toBe("Task 7.7.1");
    await save(userA, pathId, rows);
    expect(await count("from public.path_lessons l join public.path_steps s on s.id = l.step_id where s.path_id = $1", [pathId])).toBe(300);
  });

  it("keeps the previous paths and makes the new one the active one", async () => {
    await db.query("delete from public.paths where user_id = $1", [userB]);
    const v2 = (await db.query<{ id: string }>("insert into public.paths (user_id, dream, is_active) values ($1, 'old dream', true) returning id", [userB])).rows[0].id;
    await db.query("insert into public.path_steps (path_id, position, title) values ($1, 1, 'old step')", [v2]);

    const first = crypto.randomUUID();
    await save(userB, first, skeletonToRows(fallbackSkeleton(target, "en"), { pathId: first, userId: userB, lang: "en" }));
    const second = crypto.randomUUID();
    const rows = skeletonToRows(fallbackSkeleton(target, "en"), { pathId: second, userId: userB, lang: "en" });
    await save(userB, second, rows);

    const paths = (await db.query<{ id: string; is_active: boolean }>("select id, is_active from public.paths where user_id = $1 order by id", [userB])).rows;
    expect(paths.map((p) => p.id).sort()).toEqual([v2, first, second].sort());
    expect(paths.filter((p) => p.is_active).map((p) => p.id)).toEqual([second]);
    expect(await count("from public.path_steps where path_id = $1", [v2])).toBe(1);
    expect(await count("from public.path_lessons l join public.path_steps s on s.id = l.step_id where s.path_id = $1", [second])).toBe(rows.lessons.length);
  });

  it("skips steps and lessons that point outside the new path", async () => {
    const otherChapter = (await db.query<{ id: string }>("select id from public.path_chapters where user_id = $1 limit 1", [userB])).rows[0].id;
    const pathId = crypto.randomUUID();
    const rows = skeletonToRows(fallbackSkeleton(target, "bg"), { pathId, userId: userA, lang: "bg" });
    rows.steps[0].chapter_id = otherChapter; // a step attached to Boris's chapter
    await save(userA, pathId, rows);
    expect(await count("from public.path_steps where path_id = $1", [pathId])).toBe(rows.steps.length - 1);
    expect(await count("from public.path_steps where chapter_id = $1 and path_id = $2", [otherChapter, pathId])).toBe(0);
    // the step's lessons are skipped with it
    expect(await count("from public.path_lessons l join public.path_steps s on s.id = l.step_id where s.path_id = $1", [pathId])).toBe(rows.lessons.filter((l) => l.step_id !== rows.steps[0].id).length);
  });

  it("can only be called by the server (service role)", async () => {
    const pathId = crypto.randomUUID();
    const rows = skeletonToRows(fallbackSkeleton(target, "bg"), { pathId, userId: userA, lang: "bg" });
    await expect(save(userA, pathId, rows, "authenticated")).rejects.toThrow(/permission denied/);
    expect(await count("from public.paths where id = $1", [pathId])).toBe(0);
  });
});
