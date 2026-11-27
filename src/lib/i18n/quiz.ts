/** Text for the quiz game's server answers (the app has its own screen text). */
export const quizEn = {
  notYours: "This lesson isn't available.",
  locked: "Finish the lesson before this one first.",
  stepLocked: "Get to this step on your path first.",
  noHearts: (minutes: number) => `You're out of hearts. The next one comes back in ${minutes} min.`,
  aiBusy: "The AI couldn't write this lesson right now. Please try again in a minute.",
  badAnswers: "Something went wrong with your answers. Please play the lesson again.",
  trueFalse: ["True", "False"],
};

export const quizBg: typeof quizEn = {
  notYours: "Този урок не е достъпен.",
  locked: "Първо завърши предишния урок.",
  stepLocked: "Първо стигни до тази стъпка от пътя си.",
  noHearts: (minutes: number) => `Свършиха ти сърцата. Следващото се връща след ${minutes} мин.`,
  aiBusy: "AI не успя да напише урока точно сега. Опитай отново след минута.",
  badAnswers: "Нещо се обърка с отговорите ти. Изиграй урока отново.",
  trueFalse: ["Вярно", "Невярно"],
};
