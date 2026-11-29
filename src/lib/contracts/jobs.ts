import type { SkillKey } from "./skills";

export type JobLevel = "intern" | "junior" | "mid" | "senior";
export type JobSourceId = "role" | "listing" | "external";

export type Requirement = {
  skill: SkillKey;
  label: string;
  weight: 1 | 2 | 3;
  /** Required level from 0 to 100. */
  minLevel: number;
};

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

/** Check site-key syntax before looking up the key in the allow-list. */
export function isExternalJobSource(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 253) return false;
  return value.split(".").every((part) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part));
}

/** A job ad mapped to the shared shape by an allow-listed source module. */
export type ExternalJob = {
  /** Lowercase site key. Allow-list new keys in the source registry under `src/lib/jobs/`. */
  source: string;
  sourceJobId: string;
  url: string;
  title: string;
  company: string | null;
  city: string | null;
  salaryText: string | null;
  postedAt: string | null;
  description: string | null;
  closed?: boolean;
  validThrough?: string;
  remote?: boolean;
  techStack: string[];
};
