/**
 * TEMPORARY STAND-IN for Martin's Day 0 contracts (`src/lib/contracts/**`, PARALLEL_PLAN.md §2).
 *
 * Day 0 has not landed yet, so Denislav's part (profile & jobs) builds against this copy of the types
 * and helpers, written to match the §2 sketch name for name. When `src/lib/contracts/` is merged,
 * switch every `@/lib/compat/contracts-shim` import to `@/lib/contracts/...` and delete this file;
 * no other change should be needed. Keep this file free of server-only code so tests and client
 * components can import it.
 */

// ---------------------------------------------------------------- feature flag

/** Everything v3 sits behind FEATURE_V3=1 (server env), so `main` can deploy at any time. */
export function isV3Enabled(): boolean {
  return process.env.FEATURE_V3 === "1";
}

// ---------------------------------------------------------------- skills

export type SkillKey = string & { readonly __brand: "SkillKey" };

/** Common spellings that mean one skill. Keys and values are already lowercase. */
const SKILL_SYNONYMS: Record<string, string> = {
  reactjs: "react",
  "react.js": "react",
  "react js": "react",
  js: "javascript",
  ecmascript: "javascript",
  ts: "typescript",
  nodejs: "node.js",
  node: "node.js",
  "node js": "node.js",
  nextjs: "next.js",
  "next js": "next.js",
  vuejs: "vue",
  "vue.js": "vue",
  postgres: "postgresql",
  psql: "postgresql",
  py: "python",
  "c#": "csharp",
  "c sharp": "csharp",
  "c++": "cpp",
  golang: "go",
  "ms excel": "excel",
  "microsoft excel": "excel",
  "ms word": "word",
  "microsoft word": "word",
  "adobe photoshop": "photoshop",
  "adobe illustrator": "illustrator",
  "ui/ux": "ui design",
  "ux/ui": "ui design",
  "комуникативни умения": "комуникация",
  "комуникативност": "комуникация",
  "работа в екип": "екипна работа",
};

/** lowercase, trimmed, one space between words, no zero-width characters, common synonyms folded together. */
export function normalizeSkill(raw: string): SkillKey {
  const cleaned = raw
    .normalize("NFKC")
    .replace(/[​-‍﻿]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[\s.,;:!?\-–—"'`]+|[\s.,;:!?\-–—"'`]+$/g, "");
  return (SKILL_SYNONYMS[cleaned] ?? cleaned) as SkillKey;
}

export type EvidenceSource = "linkedin" | "achievement" | "lesson" | "exercise" | "review" | "interview" | "certificate";
/** `level` is 0-100. */
export type SkillEvidence = { skill: SkillKey; level: number; source: EvidenceSource; refId: string | null };

/** One table of levels, so everyone scores evidence the same way. */
export const EVIDENCE_LEVEL = {
  linkedin: 50, // the LinkedIn parser may raise it for years of matching experience, up to 80
  achievement: 55,
  lesson: 35,
  exercise: 60,
  review: 70,
  interview: 85,
  certificate: 80,
} as const satisfies Record<EvidenceSource, number>;

/** Highest level per skill. Levels are clamped to 0-100 and skills that score 0 are left out. */
export function skillLevels(evidence: SkillEvidence[]): Map<SkillKey, number> {
  const levels = new Map<SkillKey, number>();
  for (const item of evidence) {
    if (!item.skill) continue;
    const level = Math.max(0, Math.min(100, Math.round(item.level)));
    if (level <= 0) continue;
    if (level > (levels.get(item.skill) ?? 0)) levels.set(item.skill, level);
  }
  return levels;
}

// ---------------------------------------------------------------- jobs

export type JobLevel = "intern" | "junior" | "mid" | "senior";
export const JOB_LEVELS: readonly JobLevel[] = ["intern", "junior", "mid", "senior"];
export type JobSourceId = "role" | "listing" | "jobs_bg" | "dev_bg" | "jobtiger_bg" | "zaplata_bg" | "linkedin_jobs";
/** The five sites that are read through Apify (not our own listings or a role profile). */
export type ExternalSourceId = Exclude<JobSourceId, "role" | "listing">;
export const EXTERNAL_SOURCES: readonly ExternalSourceId[] = ["jobs_bg", "dev_bg", "jobtiger_bg", "zaplata_bg", "linkedin_jobs"];

/** weight 3 = must have, 2 = important, 1 = nice to have. `minLevel` is 1-100. */
export type Requirement = { skill: SkillKey; label: string; weight: 1 | 2 | 3; minLevel: number };

export type JobProfile = {
  id: string;
  source: JobSourceId;
  title: string;
  company: string | null;
  city: string | null;
  url: string | null;
  level: JobLevel;
  requirements: Requirement[];
};

/** One job ad from any site, after that source's mapper (each actor names its fields differently). */
export type ExternalJob = {
  source: ExternalSourceId;
  sourceJobId: string;
  url: string;
  title: string;
  company: string | null;
  city: string | null;
  salaryText: string | null;
  postedAt: string | null;
  description: string | null;
  techStack: string[];
};

// ---------------------------------------------------------------- compatibility

export type SkillGap = { skill: SkillKey; label: string; have: number; need: number; weight: number };
export type Compat = {
  percent: number;
  strengths: { skill: SkillKey; label: string; level: number }[];
  gaps: SkillGap[];
};

// ---------------------------------------------------------------- profile facts (from LinkedIn or a PDF)

export type ProfileFacts = {
  headline: string;
  location: string;
  summary: string;
  experience: { title: string; company: string; from: string | null; to: string | null; description: string }[];
  education: { school: string; degree: string; field: string; from: string | null; to: string | null }[];
  skills: { name: string; endorsements: number }[];
  languages: { name: string; level: string }[];
  certifications: { name: string; issuer: string; issuedAt: string | null; url: string | null }[];
  projects: { name: string; description: string; url: string | null }[];
};

export function emptyProfileFacts(): ProfileFacts {
  return { headline: "", location: "", summary: "", experience: [], education: [], skills: [], languages: [], certifications: [], projects: [] };
}

// ---------------------------------------------------------------- chapters (Martin's coach contract)

export type ChapterStatus = { stepsDone: number; stepsTotal: number; interviewPassed: boolean; done: boolean };
