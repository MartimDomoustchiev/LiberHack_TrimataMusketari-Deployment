import type { generateStructured } from "@/lib/ai/claude";
import { normalizeSkill } from "@/lib/contracts";
import { DICTS, type Lang } from "@/lib/i18n/dictionaries";
import type { OpenAlexClient } from "@/lib/openalex/client";
import { buildSkeletonPrompt, isUsableSkeleton, markTestOut, sanitizeSkeleton, SkeletonSchema, slugify } from "./skeleton";
import { buildSourcePack } from "./sources";
import {
  JOB_LEVELS, LEVEL_BAR,
  type Concept, type JobLevel, type PathSkeleton, type PathTarget, type SkeletonStep, type SkillKey, type SkillLevels, type SourcePack,
} from "./types";

/**
 * ALE-2 path generation, without the database: OpenAlex source pack -> one Claude call (Gemini if Claude
 * is unavailable) -> sanitized skeleton -> test-out marks. Never throws and never returns an empty path:
 * if every model fails, a simple non-AI path built from the job's requirements is returned.
 *
 * skeletonToRows() maps the result to the columns of the v3_core migration (plus source_ids from
 * 20261129000050_v3_path_save); save.ts writes them in one transaction.
 */

export const MAX_TARGET_TITLE = 120;
const MAX_REQUIREMENTS = 12;

export type GenerateDeps = {
  openAlex: OpenAlexClient;
  generate: typeof generateStructured;
  /** English version of a title typed in Cyrillic, for searching OpenAlex (englishSearchTitle in english.ts). Optional. */
  englishTitle?: (title: string) => Promise<string | null>;
};

export type GeneratedPath = {
  skeleton: PathSkeleton;
  via: "claude" | "gemini" | "fallback";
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

/** The levels from intern up to the target, at most 4 chapters. */
function levelsUpTo(target: JobLevel): JobLevel[] {
  return JOB_LEVELS.slice(0, JOB_LEVELS.indexOf(target) + 1);
}

/**
 * The non-AI path: one chapter per level up to the target, the requirements spread over the chapters by
 * how advanced they are, three lessons per skill, and a project and interview step so it is never thin.
 */
export function fallbackSkeleton(target: PathTarget, lang: Lang): PathSkeleton {
  const text = DICTS[lang].learn.fallback;
  const job = target.title || text.dreamJob;
  const jobKey = normalizeSkill(job);
  const levels = levelsUpTo(target.level);
  const reqs = [...target.requirements].sort((a, b) => a.minLevel - b.minLevel || b.weight - a.weight);
  const skills: { key: SkillKey; label: string; minLevel: number }[] = reqs.length > 0
    ? reqs.map((r) => ({ key: r.skill, label: r.label, minLevel: r.minLevel }))
    : [{ key: jobKey, label: job, minLevel: 0 }];

  const lesson = (title: string, tag: string, skill: SkillKey) => {
    const concepts: Concept[] = [{ tag, label: title.slice(0, 60), skill }];
    return { title: title.slice(0, 80), concepts, skills: [skill], sourceIds: [] };
  };

  const used = new Set<SkillKey>();
  const chapters = levels.map((level, i) => {
    const last = i === levels.length - 1;
    const mine = skills.filter((s) => !used.has(s.key) && (last || s.minLevel <= LEVEL_BAR[level])).slice(0, 4);
    for (const s of mine) used.add(s.key);
    const steps: SkeletonStep[] = mine.map((s) => ({
      title: text.learnStep(s.label).slice(0, 80),
      description: text.learnStepBody(s.label),
      lessons: text.lessons(s.label).map((title, li) => lesson(title, `${slugify(s.key) || "skill"}-${i + 1}-${li + 1}`, s.key)),
    }));
    const chapterSkill = mine[0]?.key ?? jobKey;
    steps.push({ title: text.projectStep(job).slice(0, 80), description: text.projectStepBody, lessons: [lesson(text.projectStep(job), `project-${level}`, chapterSkill)] });
    if (last) steps.push({ title: text.interviewStep, description: text.interviewStepBody, lessons: [lesson(text.interviewStep, `interview-${level}`, chapterSkill)] });
    return { title: text.chapterTitle(level, job).slice(0, 80), goal: text.chapterGoal(level, job), level, testOut: false, steps };
  });
  return { chapters };
}

export async function generatePathSkeleton(
  input: { target: PathTarget; levels: SkillLevels; lang: Lang },
  deps: GenerateDeps,
): Promise<GeneratedPath> {
  const target = capTarget(input.target);
  const englishTitle = deps.englishTitle && !/[a-z]/i.test(target.title) ? await deps.englishTitle(target.title).catch(() => null) : null;
  const pack = await buildSourcePack(target, deps.openAlex, { englishTitle }).catch((): SourcePack => ({ topics: [], works: [] }));

  try {
    const { system, prompt } = buildSkeletonPrompt({ target, levels: input.levels, pack, lang: input.lang });
    const result = await deps.generate({ task: "path", system, prompt, schema: SkeletonSchema });
    const skeleton = sanitizeSkeleton(result.output, pack, target);
    if (!isUsableSkeleton(skeleton)) throw new Error("the model returned too little to use");
    return { skeleton: markTestOut(skeleton, input.levels), via: result.via, model: result.model, pack };
  } catch (err) {
    console.error("[learn] path generation fell back to the non-AI path:", err instanceof Error ? err.message.slice(0, 160) : err);
    return { skeleton: markTestOut(fallbackSkeleton(target, input.lang), input.levels), via: "fallback", model: null, pack };
  }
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
