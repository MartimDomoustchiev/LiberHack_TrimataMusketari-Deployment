/**
 * Types for the v3 path generator (ALE-2).
 *
 * TODO(contracts): these are LOCAL STAND-INS for the shared types Martin defines in the Day 0 contracts PR
 * (src/lib/contracts/*, sketched in PARALLEL_PLAN.md §2). They have the same field names as that sketch so
 * the switch is an import change. Once the contracts are merged, delete the duplicates here and import
 * JobLevel, Requirement, JobProfile, Concept and LessonSource from "@/lib/contracts". See FOLLOWUPS.md #1.
 */

export const JOB_LEVELS = ["intern", "junior", "mid", "senior"] as const;
export type JobLevel = (typeof JOB_LEVELS)[number];

/** TODO(contracts): same shape as `Requirement` in the contract sketch; `skill` should become a SkillKey. See FOLLOWUPS.md #1, #2. */
export type Requirement = { skill: string; label: string; weight: 1 | 2 | 3; minLevel: number };

/**
 * What the path aims at. A subset of the contract's `JobProfile` (Denislav's career picker produces
 * the full one); a typed dream becomes one with `targetFromDream`.
 */
export type PathTarget = { title: string; level: JobLevel; requirements: Requirement[] };

/** The user's current level per skill, 0-100 (from skill_evidence). Keys are lowercase skill labels for now. */
export type SkillLevels = Map<string, number>;

/** TODO(contracts): `Concept` in the sketch also carries `skill: SkillKey`; added when normalizeSkill exists. See FOLLOWUPS.md #2. */
export type Concept = { tag: string; label: string };

// ---------------------------------------------------------------- the skeleton Claude writes, after sanitizing

export type SkeletonLesson = { title: string; concepts: Concept[]; skills: string[]; sourceIds: string[] };
export type SkeletonStep = { title: string; description: string; lessons: SkeletonLesson[] };
export type SkeletonChapter = { title: string; goal: string; level: JobLevel; testOut: boolean; steps: SkeletonStep[] };
export type PathSkeleton = { chapters: SkeletonChapter[] };

// ---------------------------------------------------------------- source material from OpenAlex

export type PackTopic = { id: string; name: string; keywords: string[]; field: string | null };
export type PackWork = { id: string; title: string; year: number | null; url: string; abstract: string; topicId: string | null };
export type SourcePack = { topics: PackTopic[]; works: PackWork[] };

/**
 * The lowest skill level that counts as "already knows this" for a chapter's level, used to mark a
 * chapter as test-out (skip it by passing its interview). LinkedIn evidence starts at 50 and goes up to 80
 * with years of experience, so junior-level skills need some real experience, not just a mention.
 * TODO(contracts): align with Martin's interview pass rule if it moves into contracts. See FOLLOWUPS.md #3.
 */
export const LEVEL_BAR: Record<JobLevel, number> = { intern: 40, junior: 55, mid: 70, senior: 85 };
