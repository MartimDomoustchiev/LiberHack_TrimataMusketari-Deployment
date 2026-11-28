import { normalizeSkill, type LessonContent } from "@/lib/contracts";
import type { Lang } from "@/lib/i18n/dictionaries";

export const mentorLessonId = "bd9f32fe-6847-49d3-9adc-686cb4cebf57";

const skill = normalizeSkill("Data literacy");
const lessons: Record<Lang, Pick<LessonContent, "concepts" | "sections">> = {
  en: {
    concepts: [
      { tag: "mean", label: "Mean", skill },
      { tag: "median", label: "Median", skill },
      { tag: "outlier", label: "Outlier", skill },
    ],
    sections: [{
      id: "wait-times",
      heading: "A kiosk's wait times",
      body: "The waits were 2, 3 and 10 minutes. The mean is 5 minutes and the median is 3 minutes.",
      speakable: "The waits were two, three and ten minutes.",
    }],
  },
  bg: {
    concepts: [
      { tag: "mean", label: "Средна стойност", skill },
      { tag: "median", label: "Медиана", skill },
      { tag: "outlier", label: "Нетипична стойност", skill },
    ],
    sections: [{
      id: "wait-times",
      heading: "Време за чакане на павилиона",
      body: "Клиентите чакаха 2, 3 и 10 минути. Средната стойност е 5 минути, а медианата е 3 минути.",
      speakable: "Клиентите чакаха две, три и десет минути.",
    }],
  },
};

const questions = {
  en: ["Why do we sort first?", "What changes when a wait is much longer than the others?"],
  bg: ["Защо първо подреждаме стойностите?", "Какво се променя, ако едно чакане е много по-дълго?"],
};

/** Return the fictional kiosk lesson and its recorded activity in the requested language. */
export function mentorLessonFixture(lang: Lang) {
  return {
    lesson: lessons[lang],
    progress: { timeSpentS: 247, replays: 2 },
    tutorMessages: [
      { role: "user" as const, content: questions[lang][0] },
      {
        role: "assistant" as const,
        content: lang === "en" ? "Sorting shows the middle." : "Така виждаш средата.",
      },
      { role: "user" as const, content: questions[lang][1] },
    ],
  };
}
