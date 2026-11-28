import type { JobLevel } from "@/lib/contracts";
import { learnGameBg, learnGameEn } from "./learn-game";
import { learnLessonBg, learnLessonEn } from "./learn-lesson";
import { learnPathBg, learnPathEn } from "./learn-path";
import { learnPlayerBg, learnPlayerEn } from "./learn-player";
import { learnTutorBg, learnTutorEn } from "./learn-tutor";
import { learnVoiceBg, learnVoiceEn } from "./learn-voice";

/**
 * Strings for the v3 learning path (Aleksandar's area), in English and Bulgarian. Read through getT() or DICTS[lang].
 * Each part of the lane has its own file (learn-lesson, learn-path, learn-player, learn-tutor, learn-voice).
 */

const LEVEL_EN: Record<JobLevel, string> = { intern: "your first internship", junior: "junior", mid: "mid-level", senior: "senior" };
const LEVEL_BG: Record<JobLevel, string> = { intern: "първия ти стаж", junior: "джуниър", mid: "мидъл", senior: "сениър" };

export const learnEn = {
  game: learnGameEn,
  lesson: learnLessonEn,
  path: learnPathEn,
  player: learnPlayerEn,
  tutor: learnTutorEn,
  voice: learnVoiceEn,
  /** Messages of the createLearningPath action (src/app/actions/learn.ts). Path errors reuse t.path.err. */
  create: {
    off: "This isn't available yet.",
    notReady: "New learning paths are still being set up. Try again later.",
    employer: "Learning paths are for job seekers.",
    jobNotFound: "We couldn't find that job. Pick it again.",
  },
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
  game: learnGameBg,
  lesson: learnLessonBg,
  path: learnPathBg,
  player: learnPlayerBg,
  tutor: learnTutorBg,
  voice: learnVoiceBg,
  create: {
    off: "Това още не е достъпно.",
    notReady: "Новите учебни пътища още се подготвят. Опитай пак по-късно.",
    employer: "Учебните пътища са за търсещите работа.",
    jobNotFound: "Не намерихме тази позиция. Избери я отново.",
  },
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
