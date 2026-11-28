import { strings as quiz } from '../quiz/strings';

export const strings = {
  bg: {
    lesson: quiz.bg.lesson,
    focuses: ['Основи', 'Инструменти и термини', 'Как се прави', 'Реални ситуации', 'Грешки и качество', 'Тест на етапа'],
    stage: (n: number) => `Етап ${n}`,
    progress: (n: number, total: number) => `${n}/${total} урока`,
    state: { current: 'Следващ урок', open: 'Достъпен', done: 'Завършен', locked: 'Заключен', soon: 'Скоро' },
    milestone: 'Цел на етапа', begin: 'Започни', openMilestone: 'Отвори',
    start: 'Започни урока', replay: 'Повтори', notStarted: 'Предстои да започнеш този урок.',
    xpHint: (xp: number) => `До +${xp} XP на верен отговор`,
    bestScore: 'Най-добър резултат', starsLabel: (n: number) => n === 1 ? '1 звезда' : `${n} звезди`,
    lockedStage: 'Първо завърши предходните етапи от пътя си.',
    lockedLesson: (n: number) => `Първо завърши урок ${n}.`,
    soonBody: 'Уроците за този етап идват скоро.',
    log: 'Запиши постижение', closeDetails: 'Затвори подробностите',
  },
  en: {
    lesson: quiz.en.lesson,
    focuses: ['Basics', 'Tools & terms', "How it's done", 'Real situations', 'Mistakes & quality', 'Step test'],
    stage: (n: number) => `Stage ${n}`,
    progress: (n: number, total: number) => `${n}/${total} lessons`,
    state: { current: 'Next lesson', open: 'Available', done: 'Completed', locked: 'Locked', soon: 'Soon' },
    milestone: 'Stage milestone', begin: 'Start', openMilestone: 'Open',
    start: 'Start lesson', replay: 'Replay', notStarted: 'You haven’t started this lesson yet.',
    xpHint: (xp: number) => `Up to +${xp} XP per correct answer`,
    bestScore: 'Best score', starsLabel: (n: number) => n === 1 ? '1 star' : `${n} stars`,
    lockedStage: 'Complete the earlier stages on your path first.',
    lockedLesson: (n: number) => `Finish lesson ${n} first.`,
    soonBody: 'Lessons for this stage are coming soon.',
    log: 'Log an achievement', closeDetails: 'Close details',
  },
};
export type MapStrings = typeof strings.bg;
