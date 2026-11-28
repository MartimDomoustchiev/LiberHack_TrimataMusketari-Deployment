import type { generateStructured, StructuredResult } from "@/lib/ai/claude";
import { normalizeSkill } from "@/lib/contracts";
import { DICTS, type Lang } from "@/lib/i18n/dictionaries";
import type { OpenAlexClient } from "@/lib/openalex/client";
import {
  buildChapterPrompt, buildOutlinePrompt, ChapterDetailsSchema, isUsableSkeleton, levelsUpTo, LIMITS,
  markTestOut, OutlineSchema, sanitizeOutline, sanitizeSkeleton, type ChapterDetails, type ChapterOutline, type RawSkeleton,
} from "./skeleton";
import { buildSourcePack } from "./sources";
import {
  JOB_LEVELS, LEVEL_BAR,
  type Concept, type JobLevel, type PathSkeleton, type PathTarget, type SkillKey, type SkillLevels, type SourcePack,
} from "./types";

export const MAX_TARGET_TITLE = 120;
const MAX_REQUIREMENTS = 12;
const SOURCE_PACK_MS = 20_000;
const OUTLINE_MS = 40_000;
// Leave time inside the route's 180-second limit for auth, quota and saving the path.
const PATH_GENERATION_MS = 140_000;
const EMPTY_PACK: SourcePack = { topics: [], works: [] };

export type GenerateDeps = {
  openAlex: OpenAlexClient;
  generate: typeof generateStructured;
  /** English version of a title typed in Cyrillic, for searching OpenAlex (englishSearchTitle in english.ts). Optional. */
  englishTitle?: (title: string) => Promise<string | null>;
};

export type GeneratedPath = {
  skeleton: PathSkeleton;
  via: "claude" | "gemini" | "mixed" | "fallback";
  model: string | null;
  pack: SourcePack;
};

/**
 * A typed dream as a target, with no requirements (OpenAlex is then searched by the title only).
 * When Denislav's career picker is used, its JobProfile is the target instead. See FOLLOWUPS.md #7.
 */
export function targetFromDream(dream: string, level: JobLevel = "junior"): PathTarget {
  return { title: dream.replace(/\s+/g, " ").trim().slice(0, MAX_TARGET_TITLE), level, requirements: [] };
}

function capTarget(t: PathTarget): PathTarget {
  return {
    title: t.title.replace(/\s+/g, " ").trim().slice(0, MAX_TARGET_TITLE),
    level: JOB_LEVELS.includes(t.level) ? t.level : "junior",
    requirements: t.requirements.slice(0, MAX_REQUIREMENTS),
  };
}

function fallbackLesson(title: string, skill: string, chapter: number, step: number, lesson: number) {
  return { title, concepts: [{ tag: `fallback-${chapter + 1}-${step + 1}-${lesson + 1}`, label: title, skill }], skills: [skill], sourceIds: [] };
}

/** One chapter per level, with shared practice and six lessons for each distinct required skill. */
export function fallbackSkeleton(target: PathTarget, lang: Lang): PathSkeleton {
  target = capTarget(target);
  const text = DICTS[lang].learn.fallback;
  const job = target.title || text.dreamJob;
  const levels = levelsUpTo(target.level);
  const reqs = [...target.requirements].sort((a, b) => a.minLevel - b.minLevel || b.weight - a.weight);
  const skills = new Map<SkillKey, (typeof reqs)[number]>();
  for (const req of reqs) if (!skills.has(req.skill)) skills.set(req.skill, req);
  const required = [...skills.values()];
  const jobSkill = required[0]?.skill ?? (normalizeSkill(job) || normalizeSkill(text.dreamJob));
  if (!required.length) required.push({ skill: jobSkill, label: job.slice(0, LIMITS.label), weight: 1, minLevel: 0 });

  const chapters = levels.map((level, ci) => {
    const mine = required.filter(({ minLevel }) => (levels.find((candidate) => minLevel <= LEVEL_BAR[candidate]) ?? target.level) === level);
    const chapterSkill = mine[0]?.skill ?? jobSkill;
    const steps = [
      ...(level === "intern" ? text.foundations.map((step) => ({ ...step, skill: chapterSkill })) : []),
      ...mine.map(({ label, skill }) => ({ title: text.learnStep(label), description: text.learnStepBody(label), lessons: text.lessons(label), skill })),
      ...[
        text.scenario,
        { title: text.interviewStep, description: text.interviewStepBody, lessons: text.interviewLessons },
        { title: text.projectStep(job), description: text.projectStepBody, lessons: text.projectLessons },
      ].map((step) => ({ ...step, lessons: step.lessons.map((title) => text.atLevel(title, level)), skill: chapterSkill })),
    ];
    return {
      title: text.chapterTitle(level, job), goal: text.chapterGoal(level, job), level,
      steps: steps.map(({ title, description, lessons, skill }, si) => ({
        title, description, lessons: lessons.map((lesson, li) => fallbackLesson(lesson, skill, ci, si, li)),
      })),
    };
  });
  return sanitizeSkeleton({ chapters }, EMPTY_PACK, target);
}

export function generationBudget(deadline: number, now: number, geminiMs: number): { totalMs: number; claudeMs: number } | null {
  const totalMs = deadline - now;
  return totalMs > 0 ? { totalMs, claudeMs: Math.max(1, totalMs - geminiMs) } : null;
}

async function withDeadline<T>(deadline: number, run: (expired: Promise<never>) => Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Path generation deadline reached")), Math.max(0, deadline - Date.now()));
  });
  try {
    return await run(expired);
  } finally {
    clearTimeout(timer);
  }
}

function fitsOutline(details: ChapterDetails, chapter: ChapterOutline): boolean {
  return details.steps.length === chapter.steps.length && details.steps.every((step, i) =>
    step.description.trim() && step.lessons.length === chapter.steps[i].lessonTitles.length,
  );
}

/** Each result occupies its outline slot even if another chapter finished first or timed out. */
export function assembleChapters(outline: readonly ChapterOutline[], details: readonly (ChapterDetails | null)[], lang: Lang): RawSkeleton {
  const { outlineStepBody } = DICTS[lang].learn.fallback;
  return { chapters: outline.map(({ title, goal, level, steps }, ci) => ({
    title, goal, level,
    steps: steps.map(({ title, lessonTitles, skill }, si) => {
      const step = details[ci]?.steps[si];
      return {
        title, description: step?.description ?? outlineStepBody,
        lessons: lessonTitles.map((title, li) => step ? { ...step.lessons[li], title } : fallbackLesson(title, skill, ci, si, li)),
      };
    }),
  })) };
}

export async function generatePathSkeleton(
  input: { target: PathTarget; levels: SkillLevels; lang: Lang },
  deps: GenerateDeps,
): Promise<GeneratedPath> {
  const target = capTarget(input.target);
  let calls = 0;
  const sourceDeadline = Date.now() + SOURCE_PACK_MS;
  const pack = await withDeadline(sourceDeadline, async (expired) => {
    const translate = !/[a-z]/i.test(target.title) ? deps.englishTitle : undefined;
    let englishTitle = null;
    if (translate) {
      calls++;
      englishTitle = await Promise.race([Promise.resolve().then(() => translate(target.title)).catch(() => null), expired]);
    }
    return Promise.race([buildSourcePack(target, deps.openAlex, { englishTitle }), expired]);
  }).catch(() => EMPTY_PACK);

  const finish = (skeleton: PathSkeleton, via: GeneratedPath["via"], model: string | null, aiChapters: number): GeneratedPath => {
    const lessons = skeleton.chapters.reduce((total, chapter) => total + chapter.steps.reduce((n, step) => n + step.lessons.length, 0), 0);
    console.info(`[learn] path generation calls=${calls} aiChapters=${aiChapters} fallbackChapters=${skeleton.chapters.length - aiChapters} lessons=${lessons}`);
    return { skeleton: markTestOut(skeleton, input.levels), via, model, pack };
  };

  const context = { ...input, target, pack };
  const started = Date.now();
  const deadline = started + PATH_GENERATION_MS;
  const outlineDeadline = started + OUTLINE_MS;
  let outline: ChapterOutline[];
  let outlineResult: StructuredResult<unknown>;
  try {
    const { system, prompt } = buildOutlinePrompt(context);
    const budget = generationBudget(outlineDeadline, Date.now(), 10_000);
    if (!budget) throw new Error("No time to write the path outline");
    const result = await withDeadline(outlineDeadline, (expired) => {
      calls++;
      return Promise.race([deps.generate({ task: "path", system, prompt, schema: OutlineSchema, effort: "low", maxTokens: 10_000 }, budget), expired]);
    });
    const cleaned = sanitizeOutline(result.output, target);
    if (!isUsableSkeleton(cleaned, target.level)) throw new Error("The path outline is incomplete");
    outline = cleaned.chapters;
    outlineResult = result;
  } catch {
    return finish(fallbackSkeleton(target, input.lang), "fallback", null, 0);
  }

  // Race each call separately against the same timer so timed-out calls leave completed chapters intact.
  const results = await withDeadline(deadline, (expired) => Promise.all(outline.map(async (chapter, i) => {
    const earlierLessonTitles = outline.slice(0, i).flatMap(({ steps }) => steps.flatMap(({ lessonTitles }) => lessonTitles));
    const { system, prompt } = buildChapterPrompt({ ...context, chapter, earlierLessonTitles });
    const budget = generationBudget(deadline, Date.now(), 20_000);
    if (!budget) return null;
    try {
      calls++;
      const result = await Promise.race([
        deps.generate({ task: "path", system, prompt, schema: ChapterDetailsSchema, effort: "medium", maxTokens: 12_000 }, budget), expired,
      ]);
      return fitsOutline(result.output, chapter) ? result : null;
    } catch {
      return null;
    }
  })));
  const skeleton = sanitizeSkeleton(assembleChapters(outline, results.map((result) => result?.output ?? null), input.lang), pack, target);
  const written = results.filter((result) => result !== null);
  const used = [outlineResult, ...written];
  const via = written.length === outline.length && used.every((result) => result.via === outlineResult.via) ? outlineResult.via : "mixed";
  const model = used.every((result) => result.model === outlineResult.model) ? outlineResult.model : null;
  return finish(skeleton, via, model, written.length);
}

// ---------------------------------------------------------------- rows for the database (ALE-2b saves them)

export type SkeletonRows = {
  chapters: { id: string; user_id: string; path_id: string; sort_order: number; job_level: JobLevel; title: string; goal: string; test_out: boolean }[];
  steps: { id: string; path_id: string; chapter_id: string; position: number; title: string; description: string; done: false }[];
  /** `source_ids` is added by migration 20261129000050_v3_path_save. */
  lessons: { id: string; user_id: string; step_id: string; sort_order: number; title: string; concepts: Concept[]; lang: Lang; source_ids: string[]; lesson_content: null }[];
};

/**
 * The skeleton as rows for one insert per table (columns of supabase/migrations/20261129000018_v3_core.sql),
 * with ids made here so chapters, steps and lessons link up without a round trip. Step positions run across
 * the whole path (the v2 path page and the phone app sort steps by position); chapter and lesson sort_order
 * start at 1. A lesson's skills are stored inside its concepts.
 */
export function skeletonToRows(skeleton: PathSkeleton, opts: { pathId: string; userId: string; lang: Lang; newId?: () => string }): SkeletonRows {
  const newId = opts.newId ?? (() => crypto.randomUUID());
  const rows: SkeletonRows = { chapters: [], steps: [], lessons: [] };
  let stepPosition = 0;
  for (const [ci, c] of skeleton.chapters.entries()) {
    const chapterId = newId();
    rows.chapters.push({ id: chapterId, user_id: opts.userId, path_id: opts.pathId, sort_order: ci + 1, job_level: c.level, title: c.title, goal: c.goal, test_out: c.testOut });
    for (const s of c.steps) {
      const stepId = newId();
      rows.steps.push({ id: stepId, path_id: opts.pathId, chapter_id: chapterId, position: ++stepPosition, title: s.title, description: s.description, done: false });
      for (const [li, l] of s.lessons.entries()) {
        rows.lessons.push({ id: newId(), user_id: opts.userId, step_id: stepId, sort_order: li + 1, title: l.title, concepts: l.concepts, lang: opts.lang, source_ids: l.sourceIds, lesson_content: null });
      }
    }
  }
  return rows;
}
