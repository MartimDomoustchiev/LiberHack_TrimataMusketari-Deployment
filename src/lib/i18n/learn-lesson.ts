import type { QuizQuestion } from "@/lib/quiz";

export const learnLessonEn = {
  errors: {
    off: "Lessons aren’t available yet.",
    not_found: "We couldn’t find that lesson.",
    locked: "Finish the previous lesson to unlock this one.",
    not_ready: "We couldn’t load this lesson. Try again in a moment.",
  },
  trueFalse: ["True", "False"] as readonly [string, string],
  fallback: {
    overview: "Concepts to review",
    overviewBody: (labels: string) => `This lesson covers ${labels}. Try describing each concept in your own words and thinking of a situation where you could use it.`,
    practice: "Try a small example",
    practiceBody: (label: string) => `Pick one task where you could use ${label}. Write down what you’re trying to do, then describe one step you could take and the result you expect.`,
    review: "Check your result",
    reviewBody: "Compare what happened with what you expected. If the results differ, change one step and try again so you can tell what made the difference.",
    questions: (label: string): QuizQuestion[] => [
      {
        kind: "choice", prompt: "Where can you find the concepts to practise?",
        options: ["In a different lesson", "In this lesson’s overview", "In a list of quiz scores"], answer: 1,
        explain: "The overview lists the concepts covered by this lesson.",
      },
      {
        kind: "truefalse", prompt: `This lesson includes practice with ${label}.`,
        options: [], answer: 0, explain: "The example asks you to apply that concept to a task.",
      },
      {
        kind: "choice", prompt: "What should you write down before trying your example?",
        options: ["A list of unrelated topics", "An estimate of your next quiz score", "What you want to achieve"], answer: 2,
        explain: "A clear goal gives you a way to judge the result.",
      },
      {
        kind: "fill", prompt: "After trying your example, compare what happened with ___.",
        options: ["what you expected", "a different task’s title", "the length of your notes"], answer: 0,
        explain: "Comparing with your expected result shows whether the example worked as planned.",
      },
      {
        kind: "truefalse", prompt: "Remembering a concept’s name is enough to show you can use it.",
        options: [], answer: 1, explain: "Trying the concept in a concrete task helps you check your understanding.",
      },
      {
        kind: "choice", prompt: "Your example gave a different result than expected. What could you try next?",
        options: ["Change all the steps at once", "Change one step and try again", "Keep the result and skip the review"], answer: 1,
        explain: "Changing one step at a time helps you see which change affects the result.",
      },
    ],
  },
};

export const learnLessonBg: typeof learnLessonEn = {
  errors: {
    off: "Уроците още не са достъпни.",
    not_found: "Не намерихме този урок.",
    locked: "Завърши предишния урок, за да отключиш този.",
    not_ready: "Не успяхме да заредим урока. Опитай пак след малко.",
  },
  trueFalse: ["Вярно", "Невярно"],
  fallback: {
    overview: "Понятия за преговор",
    overviewBody: (labels) => `Този урок обхваща ${labels}. Опитай да обясниш всяко понятие със свои думи и да се сетиш за случай, в който можеш да го приложиш.`,
    practice: "Опитай с малък пример",
    practiceBody: (label) => `Избери задача, в която можеш да приложиш „${label}“. Запиши какво искаш да постигнеш, после опиши една стъпка и какъв резултат очакваш.`,
    review: "Провери резултата",
    reviewBody: "Сравни получения резултат с очаквания. Ако се различават, промени една стъпка и опитай отново, за да разбереш какво е повлияло на резултата.",
    questions: (label) => [
      {
        kind: "choice", prompt: "Къде можеш да намериш понятията, които да упражниш?",
        options: ["В друг урок", "В прегледа на този урок", "В списък с резултати от тестове"], answer: 1,
        explain: "В прегледа са изброени понятията от урока.",
      },
      {
        kind: "truefalse", prompt: `Урокът включва упражнение с „${label}“.`,
        options: [], answer: 0, explain: "В примера прилагаш понятието в конкретна задача.",
      },
      {
        kind: "choice", prompt: "Какво да запишеш, преди да изпробваш примера?",
        options: ["Списък с други теми", "Предположение за точките от следващия тест", "Какво искаш да постигнеш"], answer: 2,
        explain: "Ясната цел ти помага да прецениш резултата.",
      },
      {
        kind: "fill", prompt: "Когато изпробваш примера, сравни получения резултат с ___.",
        options: ["очаквания резултат", "заглавието на друга задача", "дължината на записките"], answer: 0,
        explain: "Сравнението с очаквания резултат показва дали примерът е проработил според плана.",
      },
      {
        kind: "truefalse", prompt: "Достатъчно е да запомниш името на понятието, за да покажеш, че можеш да го приложиш.",
        options: [], answer: 1, explain: "Провери какво разбираш, като приложиш понятието в конкретна задача.",
      },
      {
        kind: "choice", prompt: "Резултатът се различава от очаквания. Какво можеш да опиташ след това?",
        options: ["Промени всички стъпки наведнъж", "Промени една стъпка и опитай пак", "Запази резултата и пропусни проверката"], answer: 1,
        explain: "Като променяш по една стъпка, можеш да видиш коя промяна влияе на резултата.",
      },
    ],
  },
};
