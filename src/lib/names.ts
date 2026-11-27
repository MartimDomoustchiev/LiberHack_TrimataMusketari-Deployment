/**
 * A person's name needs a first and a last name, each with at least two letters. Letters of any alphabet
 * are fine, and a single hyphen or apostrophe may join parts ("Анна-Мария", "O'Brien"). Digits, symbols
 * and one-letter names ("A B", "Мария П.") are refused.
 */
export type NameCheck = "ok" | "words" | "letters";

const WORD = /^(?=(?:.*\p{L}){2})\p{L}+(?:[-'’]\p{L}+)*$/u;

/** Collapses repeated spaces and trims. Use the result when saving. */
export function cleanName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

export function checkFullName(raw: string): NameCheck {
  const parts = cleanName(raw).split(" ").filter(Boolean);
  if (parts.length < 2) return "words";
  return parts.every((p) => WORD.test(p)) ? "ok" : "letters";
}
