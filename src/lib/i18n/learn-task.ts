import type { Lang } from "./dictionaries";

export const learnTaskEn = {
  off: "Task grading isn’t available yet.",
  notFound: "This task is unavailable. Open the lesson again from your learning path.",
  invalidAnswer: (max: number) => `Write an answer of 1 to ${max} characters before checking it.`,
  unavailable: "Your task couldn’t be graded right now. You can retry or finish the exercise.",
};

export const learnTaskBg: typeof learnTaskEn = {
  off: "Проверката на задачи още не е достъпна.",
  notFound: "Тази задача е недостъпна. Отвори урока отново от учебния си път.",
  invalidAnswer: (max) => `Напиши отговор от 1 до ${max} знака, преди да го провериш.`,
  unavailable: "Задачата не може да се провери в момента. Можеш да опиташ пак или да завършиш упражнението.",
};

export const learnTaskCopy: Record<Lang, typeof learnTaskEn> = { bg: learnTaskBg, en: learnTaskEn };
