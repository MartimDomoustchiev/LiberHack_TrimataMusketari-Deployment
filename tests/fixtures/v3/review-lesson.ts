import { normalizeSkill, type AttemptResult, type Concept, type ExerciseQuestion } from "@/lib/contracts";
import type { ReviewTarget } from "@/lib/coach/review";
import type { Lang } from "@/lib/i18n/dictionaries";

export const reviewAttemptId = "a412a16e-b8d9-4907-a3d1-3d00bc17463a";
export const reviewTestId = "81698015-af28-47ff-a132-5624fb99d2d4";
export const cleanAttemptId = "8e402910-e077-4cc3-9b13-fcbb0e2463cb";
export const reviewCreatedAt = "2026-11-12T12:00:00.000Z";

type Text = [prompt: string, options: string[], explain: string];
type Exercise = { en: Text; bg: Text; id: string; concept: string; answer: number };

const exercises: Exercise[] = [
  {
    id: "median-1", concept: "median", answer: 1,
    en: [
      "What is the median of the kiosk waits of 2, 3 and 10 minutes?",
      ["2 minutes", "3 minutes", "10 minutes"],
      "The median is the middle value. Put the waits in order before finding the middle.",
    ],
    bg: [
      "Каква е медианата на времената за чакане от 2, 3 и 10 минути?",
      ["2 минути", "3 минути", "10 минути"],
      "Медианата е стойността по средата. Подреди времената, преди да намериш средата.",
    ],
  },
  {
    id: "median-2", concept: "median", answer: 2,
    en: [
      "After sorting three waits, which position shows the median?",
      ["The last position", "The first position", "The second position"],
      "The ordered list has one wait on each side of its centre. That centre is the median.",
    ],
    bg: [
      "Коя позиция показва медианата, след като подредиш три времена за чакане?",
      ["Последната позиция", "Първата позиция", "Втората позиция"],
      "В подредения списък има по една стойност от двете страни на средата. В средата е медианата.",
    ],
  },
  {
    id: "outlier-1", concept: "outlier", answer: 0,
    en: [
      "Which wait stands apart in a kiosk log of 2, 3 and 10 minutes?",
      ["10 minutes", "2 minutes", "3 minutes"],
      "An outlier sits far from the other readings.",
    ],
    bg: [
      "Кое време се отличава сред чаканията от 2, 3 и 10 минути?",
      ["10 минути", "2 минути", "3 минути"],
      "Нетипичната стойност е далеч от останалите.",
    ],
  },
  {
    id: "range-1", concept: "range", answer: 1,
    en: [
      "How do you find the range of the kiosk's wait times?",
      ["Add the shortest and longest waits", "Subtract the shortest from the longest", "Find the middle"],
      "Start at the shortest wait. The range measures how far away the longest wait is.",
    ],
    bg: [
      "Как намираш размаха на времената за чакане на павилиона?",
      ["Събираш най-краткото и най-дългото", "Изваждаш най-краткото от най-дългото", "Намираш средата"],
      "Тръгни от най-краткото чакане. Размахът показва на какво разстояние е най-дългото.",
    ],
  },
  {
    id: "mean-1", concept: "mean", answer: 2,
    en: [
      "What operation finds the mean wait in the log?",
      ["Pick the middle value", "Find the longest wait", "Divide the sum by the number of waits"],
      "Add all the waits together. Share that total evenly across the waits.",
    ],
    bg: [
      "С кое действие намираш средното време за чакане?",
      ["Избираш средната стойност в списъка", "Намираш най-дългото", "Делиш сбора на броя чакания"],
      "Събери всички времена. Разпредели сбора поравно между чаканията.",
    ],
  },
];

const labels = {
  en: { median: "Median", outlier: "Outlier", range: "Range", mean: "Mean" },
  bg: { median: "Медиана", outlier: "Нетипична стойност", range: "Размах", mean: "Средна стойност" },
};

export const reviewAttempt: AttemptResult[] = [
  { questionId: "median-1", concept: "median", chosen: 0, correct: false },
  { questionId: "outlier-1", concept: "outlier", chosen: 2, correct: false },
  { questionId: "mean-1", concept: "mean", chosen: 2, correct: true },
];

export const cleanAttempt = [{ questionId: "mean-1", concept: "mean", chosen: 2, correct: true }];

/** Return a fictional exercise and lesson with the requested tags. */
export function reviewLesson(lang: Lang, tags = ["median", "outlier", "mean"]) {
  const concepts: Concept[] = tags.map((tag) => ({
    tag,
    skill: normalizeSkill("Data literacy"),
    label: labels[lang][tag as keyof typeof labels.en],
  }));
  const exercise: ExerciseQuestion[] = exercises.filter(({ concept }) => tags.includes(concept))
    .map(({ id, concept, answer, [lang]: [prompt, options, explain] }) => ({
      id, concept, kind: "choice", prompt, options, explain, answer,
    }));
  const body = exercise.map(({ explain }) => explain).join(" ");
  const heading = lang === "en" ? "Kiosk waits" : "Чакане на павилиона";
  return { concepts, exercise, sections: [{ heading, body }] };
}

/** Make review targets from fictional lesson material. */
export function reviewTargets(lang: Lang, tags: string[]): ReviewTarget[] {
  const { concepts, exercise, sections } = reviewLesson(lang, tags);
  return concepts.map((concept) => ({ concept, exercise, lessonText: sections[0].body }));
}
