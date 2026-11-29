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
    duplicate: "You already have a path with this name. Give it another name, or open that path.",
  },
  /** Templates for paths and individual chapters when generation fails. */
  fallback: {
    dreamJob: "your dream job",
    chapterTitle: (level: JobLevel, job: string) => (level === "intern" ? `To ${LEVEL_EN.intern}` : `To ${LEVEL_EN[level]} ${job}`),
    chapterGoal: (level: JobLevel, job: string) => level === "intern"
      ? `Practise the tasks you would take on in your first internship in ${job}.`
      : `Practise the work expected at ${LEVEL_EN[level]} level in ${job}.`,
    learnStep: (skill: string) => `Learn ${skill}`,
    learnStepBody: (skill: string) => `Understand the basics of ${skill} and practise them on small tasks.`,
    projectStep: (job: string) => `Build a project as a ${job}`,
    projectStepBody: "Put what you learned into one small, finished project and add it to your log.",
    interviewStep: "Prepare for the interview",
    interviewStepBody: "Review what you learned and practise explaining what you did and why.",
    lessons: (skill: string) => [
      `${skill} basics`, `${skill} in practice`, `Common mistakes with ${skill}`,
      `Check the quality of your work with ${skill}`, `Solve a realistic problem with ${skill}`, `Explain a decision about ${skill}`,
    ],
    outlineStepBody: "Apply each topic to a small work task and check the result against the chapter goal.",
    atLevel: (title: string, level: JobLevel) => `${title} (${LEVEL_EN[level]})`,
    foundations: [
      { title: "Understand the role", description: "Find out what people in this role deliver and who relies on their work.", lessons: [
        "Typical tasks in the role", "People who use your work", "Tools and resources for the job",
        "Examples of good work", "Typical limits and constraints", "A first task to practise",
      ] },
      { title: "Plan a small task", description: "Turn a short brief into an achievable plan.", lessons: [
        "Read a task brief", "Clarify missing information", "Define success criteria",
        "Break the work into parts", "Estimate the effort", "Choose the first useful deliverable",
      ] },
      { title: "Check the result", description: "Use a repeatable checklist to find mistakes and fix them.", lessons: [
        "Create a quality checklist", "Check a normal case", "Check an unusual case",
        "Reproduce a mistake", "Prioritise corrections", "Verify the correction",
      ] },
      { title: "Work with feedback", description: "Share work in progress and use feedback to improve it.", lessons: [
        "Write a clear progress update", "Ask for specific feedback", "Clarify a review comment",
        "Decide what to change", "Document a revision", "Hand work over to a teammate",
      ] },
    ],
    scenario: { title: "Solve tasks from the job", description: "Practise decisions you would make on the job with the tools and skills from this chapter.", lessons: [
      "Choose an approach for a work task", "Adapt when a requirement changes", "Diagnose a problem under a time limit", "Explain a trade-off to a teammate",
    ] },
    interviewLessons: ["Explain how you solved a problem", "Use an example to show a skill", "Answer a scenario question", "Practise a follow-up question"],
    projectLessons: ["Set the scope of your project", "Build a first version", "Check the result against the brief", "Show the result and explain your choices"],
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
    duplicate: "Вече имаш път с това име. Дай му друго име или отвори този.",
  },
  fallback: {
    dreamJob: "мечтаната работа",
    chapterTitle: (level, job) => (level === "intern" ? `До ${LEVEL_BG.intern}` : `До ${LEVEL_BG[level]} ${job}`),
    chapterGoal: (level, job) => level === "intern"
      ? `Упражни типични задачи за първия ти стаж в сферата на ${job}.`
      : `Упражни задачи за ниво ${LEVEL_BG[level]} в сферата на ${job}.`,
    learnStep: (skill) => `Научи ${skill}`,
    learnStepBody: (skill) => `Разбери основите на ${skill} и ги упражни върху малки задачи.`,
    projectStep: (job) => `Направи проект като ${job}`,
    projectStepBody: "Събери наученото в един малък, завършен проект и го добави в дневника си.",
    interviewStep: "Подготви се за интервюто",
    interviewStepBody: "Прегледай наученото и се упражни да разказваш за проектите си: какво, как и защо.",
    lessons: (skill) => [
      `Основи на ${skill}`, `${skill} на практика`, `Чести грешки с ${skill}`,
      `Провери качеството на работата си с ${skill}`, `Реши реалистичен проблем с ${skill}`, `Обясни решение, свързано с ${skill}`,
    ],
    outlineStepBody: "Приложи всяка тема в малка задача от работата и провери дали резултатът отговаря на целта на главата.",
    atLevel: (title, level) => `${title} (${level === "intern" ? "стаж" : LEVEL_BG[level]})`,
    foundations: [
      { title: "Опознай ролята", description: "Виж какво се очаква да свършиш в тази роля и кой разчита на резултата.", lessons: [
        "Типични задачи в тази роля", "Хората, които използват резултата", "Инструменти и ресурси за работата",
        "Примери за добра работа", "Типични ограничения", "Първа задача за упражнение",
      ] },
      { title: "Планирай малка задача", description: "Превърни кратко задание в изпълним план.", lessons: [
        "Прочети заданието", "Изясни липсващата информация", "Определи критерии за успех",
        "Раздели работата на части", "Оцени нужното време", "Избери първия полезен резултат",
      ] },
      { title: "Провери резултата", description: "Използвай списък за проверка, за да откриеш и поправиш грешки.", lessons: [
        "Създай списък за проверка на качеството", "Провери типичен случай", "Провери необичаен случай",
        "Възпроизведи грешка", "Подреди поправките по важност", "Провери дали поправката работи",
      ] },
      { title: "Работи с обратна връзка", description: "Сподели незавършената работа и я подобри с обратната връзка.", lessons: [
        "Напиши ясно съобщение за напредъка", "Поискай конкретна обратна връзка", "Изясни коментар от прегледа",
        "Реши какво да промениш", "Опиши направената промяна", "Предай работата на човек от екипа",
      ] },
    ],
    scenario: { title: "Реши задачи от работата", description: "Вземи решения от практиката с инструментите и уменията от тази глава.", lessons: [
      "Избери подход за работна задача", "Приспособи се към промяна в изискванията", "Открий причината за проблем при кратък срок", "Обясни компромис пред екипа",
    ] },
    interviewLessons: ["Обясни как реши проблем", "Покажи умение с пример", "Отговори на въпрос за работна ситуация", "Упражни отговор на уточняващ въпрос"],
    projectLessons: ["Определи обхвата на проекта", "Направи първа версия", "Сравни резултата със заданието", "Покажи резултата и обясни решенията си"],
  },
};
