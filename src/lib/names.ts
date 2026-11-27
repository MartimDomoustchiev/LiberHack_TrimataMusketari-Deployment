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

// ------------------------------------------------------------------ first, middle and last name
export type NamePart = "first" | "middle" | "last";
export type NameParts = { first: string; middle: string; last: string };
export const NAME_PART_MAX = 40;

/** One part of a name: letters of any alphabet, a single hyphen or apostrophe may join pieces ("Анна-Мария"). */
export function isValidNamePart(raw: string): boolean {
  const part = cleanName(raw);
  return part.length <= NAME_PART_MAX && WORD.test(part);
}

/** Reads the parts of a name from form values. The middle name is optional; first and last are required. */
export function checkNameParts(raw: NameParts): { ok: true; parts: NameParts } | { ok: false; part: NamePart } {
  const parts = { first: cleanName(raw.first), middle: cleanName(raw.middle), last: cleanName(raw.last) };
  if (!isValidNamePart(parts.first)) return { ok: false, part: "first" };
  if (parts.middle && !isValidNamePart(parts.middle)) return { ok: false, part: "middle" };
  if (!isValidNamePart(parts.last)) return { ok: false, part: "last" };
  return { ok: true, parts };
}

export function joinName(parts: NameParts): string {
  return cleanName([parts.first, parts.middle, parts.last].filter(Boolean).join(" "));
}
