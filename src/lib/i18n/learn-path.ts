/**
 * BG/EN strings for the v3 learning lane: path. Read as t.learn.path (getT) or DICTS[lang].learn.path.
 * Only the agent that owns this area edits this file. Bulgarian uses the informal "ти", gender-neutral wording, no emoji.
 */
export const learnPathEn = {
  title: (dream: string) => `Learning path to ${dream}`,
  titleEmpty: "Your learning path",
  levels: { intern: "Intern", junior: "Junior", mid: "Mid-level", senior: "Senior" },
  lessonProgress: (done: number, total: number) => `${done} of ${total} lessons completed`,
  noLessons: "There are no lessons in this chapter yet.",
  testOut: "Already know this material? Pass the interview to skip this chapter.",
  skipped: "You skipped this chapter by passing the interview.",
  lessonDone: "Exercise completed",
  perfect: "Perfect score",
  locked: "Locked. Finish the previous lesson to unlock this one.",
  read: "Exercise next",
  stepDone: "Step completed",
  continue: "Continue",
  hub: {
    title: "Learn",
    nextLesson: "Next lesson",
    noNextLesson: "There’s no lesson to continue right now.",
    chapterProgress: "Chapter progress",
    viewPath: "View my learning path",
    emptyTitle: "Start your learning path",
    emptyBody: "Choose a career to get a path with lessons and exercises.",
  },
  create: {
    title: "Create my learning path",
    replace: "Replace my learning path",
    warning: "Creating a new learning path replaces your current path and deletes its progress.",
    dream: "Dream career",
    pending: "Creating your path…",
    pendingNote: "AI is writing your learning path. This can take a minute or longer.",
  },
};

export const learnPathBg: typeof learnPathEn = {
  title: (dream) => `Учебен път към ${dream}`,
  titleEmpty: "Твоят учебен път",
  levels: { intern: "Стаж", junior: "Начално ниво", mid: "Средно ниво", senior: "Старши специалист" },
  lessonProgress: (done, total) => `${done} от ${total} завършени урока`,
  noLessons: "В тази глава все още няма уроци.",
  testOut: "Вече знаеш материала? Премини успешно интервюто, за да пропуснеш главата.",
  skipped: "Пропусна тази глава, след като премина успешно интервюто.",
  lessonDone: "Завършено упражнение",
  perfect: "Всички отговори са верни",
  locked: "Заключен урок. Завърши предишния урок, за да отвориш този.",
  read: "Следва упражнение",
  stepDone: "Завършена стъпка",
  continue: "Продължи",
  hub: {
    title: "Уроци",
    nextLesson: "Следващ урок",
    noNextLesson: "В момента няма урок, с който да продължиш.",
    chapterProgress: "Напредък по глави",
    viewPath: "Виж учебния си път",
    emptyTitle: "Започни своя учебен път",
    emptyBody: "Избери професия, за да получиш учебен път с уроци и упражнения.",
  },
  create: {
    title: "Създай учебния ми път",
    replace: "Замени учебния ми път",
    warning: "Новият учебен път ще замени сегашния и ще изтрие напредъка ти по него.",
    dream: "Мечтана професия",
    pending: "Създаваме учебния ти път…",
    pendingNote: "AI създава учебния ти път. Това може да отнеме минута или повече.",
  },
};
