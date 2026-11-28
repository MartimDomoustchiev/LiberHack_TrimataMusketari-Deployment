import type { JobLevel } from "@/lib/contracts";

/** Strings for the v3 learning path (Aleksandar's area), in English and Bulgarian. Read through getT() or DICTS[lang]. */

const LEVEL_EN: Record<JobLevel, string> = { intern: "your first internship", junior: "junior", mid: "mid-level", senior: "senior" };
const LEVEL_BG: Record<JobLevel, string> = { intern: "първия ти стаж", junior: "джуниър", mid: "мидъл", senior: "сениър" };

export const learnEn = {
  /** The non-AI path used when every model fails (src/lib/learn/generate.ts). */
  fallback: {
    dreamJob: "your dream job",
    chapterTitle: (level: JobLevel, job: string) => (level === "intern" ? `To ${LEVEL_EN.intern}` : `To ${LEVEL_EN[level]} ${job}`),
    chapterGoal: (level: JobLevel, job: string) => `Know what is expected of a ${LEVEL_EN[level]} ${job}.`,
    learnStep: (skill: string) => `Learn ${skill}`,
    learnStepBody: (skill: string) => `Understand the basics of ${skill} and practise them on small tasks.`,
    projectStep: (job: string) => `Build a project as a ${job}`,
    projectStepBody: "Put what you learned into one small, finished project and add it to your log.",
    interviewStep: "Prepare for the interview",
    interviewStepBody: "Review what you learned and practise explaining what you did and why.",
    lessons: (skill: string): [string, string, string] => [`${skill} basics`, `${skill} in practice`, `Common mistakes with ${skill}`],
  },
};

export const learnBg: typeof learnEn = {
  fallback: {
    dreamJob: "мечтаната работа",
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
};
