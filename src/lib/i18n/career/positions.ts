/** Texts for the recommended positions part (Denislav). Add keys to BOTH objects: the Bulgarian one is typed from the English one. */
export const positionsEn = {
  recommendedTitle: "Recommended for you",
  recommendedHint: "Ranked by how well your skills match what each role asks for.",
  applyNowTitle: "You can probably apply now",
  applyNowHint: "You finished a chapter for this level and your skills match well.",
  match: (percent: number) => `${percent}% match`,
  toLearn: (skills: string) => `Still to learn: ${skills}`,
};

export const positionsBg: typeof positionsEn = {
  recommendedTitle: "Препоръчани за теб",
  recommendedHint: "Подредени по това колко добре уменията ти съвпадат с изискванията на всяка позиция.",
  applyNowTitle: "Вероятно вече можеш да кандидатстваш",
  applyNowHint: "Имаш завършена глава за това ниво и уменията ти съвпадат добре.",
  match: (percent: number) => `${percent}% съвпадение`,
  toLearn: (skills: string) => `Остава да научиш: ${skills}`,
};
