import type { AttemptResult, MentorReview } from "@/lib/contracts";
import type { Lang } from "@/lib/i18n/dictionaries";

export const mentorAttemptId = "29ca66ac-fb56-48bf-91a7-8b237aedfca2";

export const mentorAttemptFixture: { results: AttemptResult[] } = {
  results: [
    { questionId: "mean-1", chosen: 0, correct: true, concept: "mean" },
    { questionId: "median-1", chosen: 1, correct: false, concept: "median" },
    { questionId: "outlier-1", chosen: 3, correct: false, concept: "outlier" },
    { questionId: "mean-2", chosen: 2, correct: true, concept: "mean" },
    { questionId: "median-2", chosen: 1, correct: true, concept: "median" },
    { questionId: "outlier-2", chosen: 0, correct: true, concept: "outlier" },
  ],
};

export const mentorAiReviewFixture: Record<Lang, MentorReview> = {
  en: {
    summary: "You got 4 of 6 right. The missed questions were on finding the median and spotting an outlier.",
    strengths: ["You answered both questions about the mean correctly."],
    weakConcepts: ["median", "outlier"],
    nextAction: "Sort the waits of 2, 3 and 10 minutes and point to the median.",
  },
  bg: {
    summary: "Ти отговори вярно на 4 от 6. Въпросите с грешки бяха за медианата и нетипичните стойности.",
    strengths: ["Отговори вярно и на двата въпроса за средната стойност."],
    weakConcepts: ["median", "outlier"],
    nextAction: "Подреди времената от 2, 3 и 10 минути и посочи медианата.",
  },
};
