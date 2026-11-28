import type { Lang } from "@/lib/i18n/dictionaries";
import type { learnGameEn } from "@/lib/i18n/learn-game";

export type QuestionFields<Q, A> = {
  question: Q;
  answer: A;
  checked: boolean;
  onAnswer: (answer: A) => void;
  copy: typeof learnGameEn;
  contentLang: Lang;
};

export const questionFocus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
export const answerField = `min-h-11 w-full min-w-0 rounded-xl border-2 border-border bg-surface px-3 py-2 text-base text-heading ${questionFocus}`;
