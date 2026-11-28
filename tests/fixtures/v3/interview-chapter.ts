import type { InterviewChapterContext } from "@/lib/coach/interview";
import { normalizeSkill } from "@/lib/contracts/skills";
import type { Lang } from "@/lib/i18n/dictionaries";

export const interviewChapterId = "b49a599d-120f-4ef2-9b12-641f9cd14e21";
export const interviewSessionId = "c229599d-120f-4ef2-9b12-641f9cd14e22";
export const interviewLessonIds = [
  "d125599d-120f-4ef2-9b12-641f9cd14e01",
  "d125599d-120f-4ef2-9b12-641f9cd14e02",
  "d125599d-120f-4ef2-9b12-641f9cd14e03",
] as const;

export const interviewSkills = [normalizeSkill("SQL"), normalizeSkill("Data quality")];

/** Provide a fictional chapter with stable course and lesson identifiers. */
export function interviewChapterFixture(lang: Lang): InterviewChapterContext {
  const bg = lang === "bg";
  return {
    title: bg ? "Проверка на данни за доставка" : "Validating delivery data",
    goal: bg ? "Проверявай данни за измислен куриер." : "Validate data for a fictional courier service.",
    level: "junior",
    targetJob: bg ? "Анализатор на данни" : "Data Analyst",
    skills: interviewSkills,
    lessons: [
      {
        id: interviewLessonIds[0],
        title: bg ? "Обединяване на таблици" : "Joining tables",
        skills: [interviewSkills[0]],
      },
      {
        id: interviewLessonIds[1],
        title: bg ? "Проверки за липси" : "Checks for missing data",
        skills: interviewSkills,
      },
      {
        id: interviewLessonIds[2],
        title: bg ? "Докладване на грешки" : "Reporting errors",
        skills: [interviewSkills[1]],
      },
    ],
  };
}
