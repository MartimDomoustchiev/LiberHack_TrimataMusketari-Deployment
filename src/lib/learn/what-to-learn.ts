import { z } from "zod";

/**
 * "What to learn" for one job: a short report, written by Claude (Haiku 5.5, high effort), that says what a person
 * should learn for this job, in what order, and why. Pure: no database, no model call here.
 */

// No min/max in the schema (provider-compatible); sanitizeReport() enforces the limits.
export const WhatToLearnSchema = z.object({
  summary: z.string(),
  learn: z.array(z.object({
    skill: z.string(),
    why: z.string(),
    priority: z.enum(["first", "next", "later"]),
  })),
  tips: z.array(z.string()),
});

export type WhatToLearnRaw = z.infer<typeof WhatToLearnSchema>;
export type Priority = "first" | "next" | "later";
export type WhatToLearnReport = {
  summary: string;
  learn: { skill: string; why: string; priority: Priority }[];
  tips: string[];
};

/** What the model may use: the job's own text and the skills it names, split by what the person already has. */
export type JobBrief = {
  title: string;
  company: string | null;
  description: string | null;
  /** Every skill the job names. */
  skills: string[];
  /** The skills the person already has (from the match). */
  strengths: string[];
  /** The skills the person still lacks (from the match). */
  gaps: string[];
};

const MAX_SUMMARY = 600;
const MAX_ITEMS = 8;
const MAX_SKILL = 80;
const MAX_WHY = 240;
const MAX_TIPS = 4;
const MAX_TIP = 200;
const MAX_DESCRIPTION = 6000;

/** Limits and cleanup of the model's answer: empty items go, a skill is named once, every text is cut. */
export function sanitizeReport(raw: WhatToLearnRaw): WhatToLearnReport {
  const seen = new Set<string>();
  const learn: WhatToLearnReport["learn"] = [];
  for (const item of raw.learn) {
    const skill = item.skill.trim().slice(0, MAX_SKILL);
    const why = item.why.trim().slice(0, MAX_WHY);
    const key = skill.toLowerCase();
    if (!skill || !why || seen.has(key)) continue;
    seen.add(key);
    learn.push({ skill, why, priority: item.priority });
    if (learn.length === MAX_ITEMS) break;
  }
  const tips = raw.tips.map((tip) => tip.trim().slice(0, MAX_TIP)).filter(Boolean).slice(0, MAX_TIPS);
  return { summary: raw.summary.trim().slice(0, MAX_SUMMARY), learn, tips };
}

const LANGUAGE = { bg: "Bulgarian", en: "English" } as const;

/** The system text and the job text for one report. Only the given job and skills may be named. */
export function reportPrompt(brief: JobBrief, lang: "bg" | "en"): { system: string; prompt: string } {
  const system = [
    "You write a short, practical study guide for one job, for a young person who is starting out.",
    `Write in ${LANGUAGE[lang]}.`,
    "Use only the job information and the skills given. Do not invent requirements the job does not state.",
    "Never call a skill known unless it is in the 'already has' list. Skills in 'still lacks' are what to learn.",
    "For each skill say why it matters for this job, and set the priority: first (learn before applying), next, or later.",
    "Give at most 2 tips on how to show the skills (a project, a course step, a portfolio item).",
  ].join("\n");
  const lines = [
    `Job: ${brief.title}`,
    brief.company ? `Company: ${brief.company}` : null,
    brief.skills.length ? `The job names these skills: ${brief.skills.join(", ")}` : "The job names no specific skills.",
    brief.strengths.length ? `Already has: ${brief.strengths.join(", ")}` : "Already has: nothing from the list.",
    brief.gaps.length ? `Still lacks: ${brief.gaps.join(", ")}` : "Still lacks: nothing from the list.",
    brief.description ? `Job text:\n${brief.description.slice(0, MAX_DESCRIPTION)}` : null,
  ];
  return { system, prompt: lines.filter((line): line is string => line !== null).join("\n") };
}

/** The labels the report needs, as plain strings (a client component cannot take functions). */
export type WhatToLearnLabels = {
  button: string;
  pending: string;
  title: string;
  learnTitle: string;
  tipsTitle: string;
  first: string;
  next: string;
  later: string;
  busy: string;
  notFound: string;
  employer: string;
};
