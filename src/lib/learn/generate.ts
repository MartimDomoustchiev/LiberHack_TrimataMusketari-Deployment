import type { generateStructured } from "@/lib/ai/claude";
import type { Lang } from "@/lib/i18n/dictionaries";
import type { OpenAlexClient } from "@/lib/openalex/client";
import { FALLBACK_TEXT } from "./fallback-text";
import { buildSkeletonPrompt, isUsableSkeleton, markTestOut, sanitizeSkeleton, SkeletonSchema, slugify } from "./skeleton";
import { buildSourcePack } from "./sources";
import { JOB_LEVELS, LEVEL_BAR, type JobLevel, type PathSkeleton, type PathTarget, type SkeletonStep, type SkillLevels, type SourcePack } from "./types";

/**
 * ALE-2 path generation, without the database: OpenAlex source pack -> one Claude call (Gemini if Claude
 * is unavailable) -> sanitized skeleton -> test-out marks. Never throws and never returns an empty path:
 * if every model fails, a simple non-AI path built from the job's requirements is returned.
 *
 * Saving the result (paths, path_chapters, path_steps, path_lessons) waits for Martin's Day 0 migration;
 * skeletonToRows() below already maps it to rows. See FOLLOWUPS.md #5 and #6.
 */

export const MAX_TARGET_TITLE = 120;
const MAX_REQUIREMENTS = 12;

export type GenerateDeps = {
  openAlex: OpenAlexClient;
  generate: typeof generateStructured;
};

export type GeneratedPath = {
  skeleton: PathSkeleton;
  via: "claude" | "gemini" | "fallback";
  model: string | null;
  pack: SourcePack;
};

/**
 * A typed dream as a target. TODO(contracts): when Denislav's career picker exists, the target is his
 * `JobProfile` (with real requirements) and this is only used for "type your own dream". See FOLLOWUPS.md #7.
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
  const text = FALLBACK_TEXT[lang];
  const job = target.title || (lang === "bg" ? "мечтаната работа" : "your dream job");
  const levels = levelsUpTo(target.level);
  const reqs = [...target.requirements].sort((a, b) => a.minLevel - b.minLevel || b.weight - a.weight);
  const skills = reqs.length > 0 ? reqs.map((r) => ({ label: r.label, minLevel: r.minLevel })) : [{ label: job, minLevel: 0 }];

  const used = new Set<string>();
  const chapters = levels.map((level, i) => {
    const last = i === levels.length - 1;
    const mine = skills.filter((s) => !used.has(s.label) && (last || s.minLevel <= LEVEL_BAR[level])).slice(0, 4);
    for (const s of mine) used.add(s.label);
    const steps: SkeletonStep[] = mine.map((s) => ({
      title: text.learnStep(s.label).slice(0, 80),
      description: text.learnStepBody(s.label),
      lessons: text.lessons(s.label).map((title, li) => ({
        title: title.slice(0, 80),
        concepts: [{ tag: slugify(s.label) || `skill-${i + 1}-${li + 1}`, label: s.label.slice(0, 60) }],
        skills: [s.label],
        sourceIds: [],
      })),
    }));
    const projectLesson = (title: string, tag: string) => ({ title: title.slice(0, 80), concepts: [{ tag, label: title.slice(0, 60) }], skills: [], sourceIds: [] });
    steps.push({ title: text.projectStep(job).slice(0, 80), description: text.projectStepBody, lessons: [projectLesson(text.projectStep(job), `project-${level}`)] });
    if (last) steps.push({ title: text.interviewStep, description: text.interviewStepBody, lessons: [projectLesson(text.interviewStep, `interview-${level}`)] });
    return { title: text.chapterTitle(level, job).slice(0, 80), goal: text.chapterGoal(level, job), level, testOut: false, steps };
  });
  return { chapters };
}

export async function generatePathSkeleton(
  input: { target: PathTarget; levels: SkillLevels; lang: Lang },
  deps: GenerateDeps,
): Promise<GeneratedPath> {
  const target = capTarget(input.target);
  const pack = await buildSourcePack(target, deps.openAlex).catch((): SourcePack => ({ topics: [], works: [] }));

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

// ---------------------------------------------------------------- rows for the database (used once the tables exist)

export type SkeletonRows = {
  chapters: { id: string; path_id: string; position: number; level: JobLevel; title: string; goal: string; test_out: boolean }[];
  steps: { id: string; path_id: string; chapter_id: string; position: number; title: string; description: string; done: false }[];
  lessons: { id: string; step_id: string; position: number; title: string; concepts: { tag: string; label: string }[]; skills: string[]; source_ids: string[]; lang: Lang; content: null }[];
};

/**
 * The skeleton as rows for one insert per table, with ids made here so chapters, steps and lessons link up
 * without a round trip. Step positions run across the whole path (the v2 path page and the phone app sort
 * steps by position); lesson positions start at 1 in each step.
 * TODO(contracts): column names follow PARALLEL_PLAN.md §3; check them against Martin's real migration,
 * which may not have lessons.skills / lessons.source_ids yet. See FOLLOWUPS.md #5.
 */
export function skeletonToRows(skeleton: PathSkeleton, opts: { pathId: string; lang: Lang; newId?: () => string }): SkeletonRows {
  const newId = opts.newId ?? (() => crypto.randomUUID());
  const rows: SkeletonRows = { chapters: [], steps: [], lessons: [] };
  let stepPosition = 0;
  for (const [ci, c] of skeleton.chapters.entries()) {
    const chapterId = newId();
    rows.chapters.push({ id: chapterId, path_id: opts.pathId, position: ci + 1, level: c.level, title: c.title, goal: c.goal, test_out: c.testOut });
    for (const s of c.steps) {
      const stepId = newId();
      rows.steps.push({ id: stepId, path_id: opts.pathId, chapter_id: chapterId, position: ++stepPosition, title: s.title, description: s.description, done: false });
      for (const [li, l] of s.lessons.entries()) {
        rows.lessons.push({ id: newId(), step_id: stepId, position: li + 1, title: l.title, concepts: l.concepts, skills: l.skills, source_ids: l.sourceIds, lang: opts.lang, content: null });
      }
    }
  }
  return rows;
}
