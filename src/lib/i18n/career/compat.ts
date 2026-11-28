/** Texts for the compatibility part (Denislav). Add keys to BOTH objects: the Bulgarian one is typed from the English one. */
export const compatEn = {
  bar: {
    title: "How well you fit",
    strengths: "Your strengths",
    gaps: "What to learn next",
    sinceStart: (percent: number) => `+${percent}% since you started`,
    noStrengths: "No matching skills yet",
    noGaps: "Nothing missing",
  },
};

export const compatBg: typeof compatEn = {
  bar: {
    title: "Доколко пасваш",
    strengths: "Твоите силни страни",
    gaps: "Какво да научиш следващо",
    sinceStart: (percent: number) => `+${percent}% откакто започна`,
    noStrengths: "Още няма съвпадащи умения",
    noGaps: "Нищо не липсва",
  },
};
