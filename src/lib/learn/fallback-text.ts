import type { Lang } from "@/lib/i18n/dictionaries";
import type { JobLevel } from "./types";

/**
 * Text for the non-AI fallback path, in Bulgarian and English.
 * TODO(contracts): move into src/lib/i18n/learn.ts once Martin's Day 0 PR creates that file and registers it
 * in dictionaries.ts (adding it here first would conflict with that PR). See FOLLOWUPS.md #4.
 */
export type FallbackText = {
  chapterTitle: (level: JobLevel, job: string) => string;
  chapterGoal: (level: JobLevel, job: string) => string;
  learnStep: (skill: string) => string;
  learnStepBody: (skill: string) => string;
  projectStep: (job: string) => string;
  projectStepBody: string;
  interviewStep: string;
  interviewStepBody: string;
  lessons: (skill: string) => [string, string, string];
};

const LEVEL_BG: Record<JobLevel, string> = { intern: "първия ти стаж", junior: "джуниър", mid: "мидъл", senior: "сениър" };
const LEVEL_EN: Record<JobLevel, string> = { intern: "your first internship", junior: "junior", mid: "mid-level", senior: "senior" };

export const FALLBACK_TEXT: Record<Lang, FallbackText> = {
  bg: {
    chapterTitle: (level, job) => (level === "intern" ? `До ${LEVEL_BG.intern}` : `До ${LEVEL_BG[level]} ${job}`),
    chapterGoal: (level, job) => `Да владееш това, което се очаква от ${LEVEL_BG[level]} в ${job}.`,
    learnStep: (skill) => `Научи ${skill}`,
    learnStepBody: (skill) => `Разбери основите на ${skill} и ги упражни върху малки задачи.`,
    projectStep: (job) => `Направи проект като ${job}`,
    projectStepBody: "Събери наученото в един малък, завършен проект и го добави в дневника си.",
    interviewStep: "Подготви се за интервюто",
    interviewStepBody: "Прегледай наученото и се упражни да разказваш за проектите си: какво, как и защо.",
    lessons: (skill) => [`Основи на ${skill}`, `${skill} на практика`, `Чести грешки с ${skill}`],
  },
  en: {
    chapterTitle: (level, job) => (level === "intern" ? `To ${LEVEL_EN.intern}` : `To ${LEVEL_EN[level]} ${job}`),
    chapterGoal: (level, job) => `Know what is expected of a ${LEVEL_EN[level]} ${job}.`,
    learnStep: (skill) => `Learn ${skill}`,
    learnStepBody: (skill) => `Understand the basics of ${skill} and practise them on small tasks.`,
    projectStep: (job) => `Build a project as a ${job}`,
    projectStepBody: "Put what you learned into one small, finished project and add it to your log.",
    interviewStep: "Prepare for the interview",
    interviewStepBody: "Review what you learned and practise explaining what you did and why.",
    lessons: (skill) => [`${skill} basics`, `${skill} in practice`, `Common mistakes with ${skill}`],
  },
};
