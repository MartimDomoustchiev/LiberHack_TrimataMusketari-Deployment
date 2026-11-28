import type { Concept, JobLevel, JobProfile, SkillKey } from "@/lib/contracts";

/**
 * Types for the v3 path generator (ALE-2). Shared shapes (JobLevel, JobProfile, Requirement, Concept, SkillKey)
 * come from Martin's contracts in src/lib/contracts; only what is specific to path generation lives here.
 */

export type { Concept, JobLevel, Requirement, SkillKey } from "@/lib/contracts";

/** The contracts define JobLevel as a type only; this is the same list in order, for loops and ranking. */
export const JOB_LEVELS = ["intern", "junior", "mid", "senior"] as const satisfies readonly JobLevel[];

/** What the path aims at: the part of a JobProfile the generator needs (a typed dream becomes one with targetFromDream). */
export type PathTarget = Pick<JobProfile, "title" | "level" | "requirements">;

/** The user's current level per skill, 0-100, as returned by skillLevels() from the contracts. */
export type SkillLevels = ReadonlyMap<SkillKey, number>;

// ---------------------------------------------------------------- the skeleton the AI writes, after sanitizing

/** `skills` are the distinct skills of the lesson's concepts (every concept names one). */
export type SkeletonLesson = { title: string; concepts: Concept[]; skills: SkillKey[]; sourceIds: string[] };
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
 * The contracts have no level thresholds (only the interview pass rule, passesInterview), so this stays here.
 */
export const LEVEL_BAR: Record<JobLevel, number> = { intern: 40, junior: 55, mid: 70, senior: 85 };
