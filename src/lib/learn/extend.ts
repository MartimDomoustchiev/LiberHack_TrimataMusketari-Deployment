import { DICTS, type Lang } from "@/lib/i18n/dictionaries";
import { LIMITS, slugify } from "./skeleton";
import type { PathSkeleton, PathTarget, Requirement, SkillKey, SkeletonStep } from "./types";

const GAP_STEPS_PER_CHAPTER = 6;
const GAP_LESSONS_PER_STEP = 6;

function practiceStep(requirements: readonly Requirement[], lang: Lang, offset: number): SkeletonStep {
  const { fallback, voice: { job } } = DICTS[lang].learn;
  return {
    title: job.practice,
    description: job.goal,
    lessons: requirements.map(({ skill, label }, index) => ({
      title: fallback.lessons(label)[1].slice(0, LIMITS.title),
      concepts: [{ tag: `${slugify(skill) || "gap"}-${offset + index + 1}`, label, skill }],
      skills: [skill],
      sourceIds: [],
    })),
  };
}

/** Keep generated lessons intact and reserve space for any gaps the model missed. */
export function mergeGapChapter(skeleton: PathSkeleton, target: PathTarget, lang: Lang): PathSkeleton {
  const { job } = DICTS[lang].learn.voice;
  const gaps = new Set(target.requirements.map(({ skill }) => skill));
  const candidates = skeleton.chapters.flatMap(({ steps }) => steps).flatMap((step) => {
    // The stored concepts drive evidence. A retained lesson should only record evidence for this job's gaps.
    const lessons = step.lessons.filter((lesson) => lesson.concepts.length > 0 && lesson.concepts.every(({ skill }) => gaps.has(skill)))
      .slice(0, GAP_LESSONS_PER_STEP);
    if (!lessons.length) return [];
    return [{
      step: { ...step, lessons },
      skills: new Set(lessons.flatMap(({ concepts }) => concepts.map(({ skill }) => skill))),
    }];
  });

  const steps: SkeletonStep[] = [];
  const uncovered = new Set(gaps);
  while (candidates.length && steps.length < GAP_STEPS_PER_CHAPTER) {
    const countNew = (skills: ReadonlySet<SkillKey>) => [...skills].filter((skill) => uncovered.has(skill)).length;
    // Keep the original order for steps that cover the same number of new gaps.
    candidates.sort((a, b) => countNew(b.skills) - countNew(a.skills));
    const { step, skills } = candidates.shift()!;
    const slotsNeeded = Math.ceil((uncovered.size - countNew(skills)) / GAP_LESSONS_PER_STEP);
    if (steps.length + 1 + slotsNeeded > GAP_STEPS_PER_CHAPTER) break;
    steps.push(step);
    for (const skill of skills) uncovered.delete(skill);
  }

  const missing = target.requirements.filter(({ skill }) => uncovered.has(skill));
  for (let i = 0; i < missing.length; i += GAP_LESSONS_PER_STEP) {
    steps.push(practiceStep(missing.slice(i, i + GAP_LESSONS_PER_STEP), lang, i));
  }

  return {
    chapters: [{
      title: job.title(target.title).slice(0, LIMITS.title).trimEnd(),
      goal: job.goal,
      level: target.level,
      testOut: false,
      steps,
    }],
  };
}
