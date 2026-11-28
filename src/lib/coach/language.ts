import type { Lang } from "@/lib/i18n/dictionaries";

/** Below this many letters a reply is too short to judge its language. */
const MIN_LETTERS = 20;

/**
 * Prompt lines that pin the coach's reply language. The informal "ти" rule is sent only for Bulgarian:
 * sending it with English replies pulled Gemini into Bulgarian in live runs.
 */
export function replyLanguageRules(lang: Lang): string[] {
  if (lang === "bg") {
    return [
      "Write every learner-facing field in Bulgarian.",
      "Address the learner with natural, informal „ти“, never „Вие“, and use gender-neutral wording.",
      "Keep technical terms such as HTML or Git as they are.",
    ];
  }
  return [
    "Write every learner-facing field in English only, even though the learners live in Bulgaria.",
    "Do not switch to Bulgarian, even when lesson data or answers contain Bulgarian.",
    "Use gender-neutral wording.",
  ];
}

/** True when most letters are in the script of `lang` (Cyrillic for Bulgarian, Latin for English). */
export function isInLanguage(text: string, lang: Lang): boolean {
  const cyrillic = text.match(/\p{Script=Cyrillic}/gu)?.length ?? 0;
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0;
  if (cyrillic + latin < MIN_LETTERS) return true;
  const cyrillicShare = cyrillic / (cyrillic + latin);
  return lang === "bg" ? cyrillicShare >= 0.5 : cyrillicShare <= 0.5;
}

/** Thrown inside a model attempt so `withModelFallback` tries the next model instead of showing it. */
export class WrongLanguageError extends Error {
  constructor(lang: Lang) {
    super(`AI reply is not in ${lang === "bg" ? "Bulgarian" : "English"}`);
    this.name = "WrongLanguageError";
  }
}
