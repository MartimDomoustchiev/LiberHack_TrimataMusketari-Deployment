// Text for the "Ask AI" tutor sheet. The words follow the website's tutor panel (src/lib/i18n/learn-tutor.ts); the server's
// own refusals (quota, a flagged question, a lesson that is gone) come already translated from the website.
// Bulgarian: informal "ти", gender-neutral.

export const strings = {
  bg: {
    open: 'Попитай AI',
    title: 'Попитай AI',
    close: 'Затвори AI наставника',
    conversation: 'Разговор с AI наставника',
    empty: 'Задай въпрос за урока или поискай подсказка за упражнението.',
    // `check` is the label of the exercise's own Check button, so the note names exactly what the learner sees
    note: (check: string) => `AI може да греши, затова проверявай важното. По време на упражнение дава само подсказки и не издава отговора, докато не натиснеш „${check}“.`,
    learner: 'Ти',
    tutor: 'AI наставник',
    inputLabel: 'Твоят въпрос',
    placeholder: 'Напиши въпроса си…',
    count: (used: number, max: number) => `${used} от ${max} знака`,
    send: 'Изпрати',
    waiting: 'Подготвя се отговор…',
    loadingHistory: 'Зареждаме предишния разговор…',
    interrupted: 'Отговорът беше прекъснат. Задай въпроса си отново.',
    incomplete: 'Отговорът е непълен.',
    signedOut: 'Сесията ти изтече. Влез отново, за да попиташ AI наставника.',
    unavailable: 'AI наставникът временно е недостъпен. Опитай пак след малко.',
    tooLong: 'Изпрати въпрос между 1 и 500 знака.',
    said: (who: string, text: string) => `${who}: ${text}`,
  },
  en: {
    open: 'Ask AI',
    title: 'Ask AI',
    close: 'Close AI tutor',
    conversation: 'Conversation with the AI tutor',
    empty: 'Ask about the lesson or get a hint for the exercise.',
    note: (check: string) => `AI can make mistakes, so double-check anything important. During an exercise it only gives hints and does not give away the answer until you press “${check}”.`,
    learner: 'You',
    tutor: 'AI tutor',
    inputLabel: 'Your question',
    placeholder: 'Type your question…',
    count: (used: number, max: number) => `${used} of ${max} characters`,
    send: 'Send',
    waiting: 'Preparing a reply…',
    loadingHistory: 'Loading the earlier conversation…',
    interrupted: 'The reply was interrupted. Try asking again.',
    incomplete: 'The reply is incomplete.',
    signedOut: 'Your session has expired. Sign in again to ask the AI tutor.',
    unavailable: 'The AI tutor is temporarily unavailable. Try again in a moment.',
    tooLong: 'Send a question between 1 and 500 characters.',
    said: (who: string, text: string) => `${who}: ${text}`,
  },
};

export type TutorStrings = typeof strings.bg;
