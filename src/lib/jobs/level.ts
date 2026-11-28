import type { JobLevel } from "@/lib/compat/contracts-shim";

/**
 * The level a job asks for, guessed from its title (Bulgarian and English words). A guess, used for the minimum
 * skill level of its requirements and for matching chapters: "junior" when the title says nothing, because that is
 * who the site is for. Pure.
 */
export function inferLevel(title: string): JobLevel {
  const text = title.toLowerCase();
  if (/(^|[^\p{L}])(interns?|internship|trainee|стаж\p{L}*|начинаещ\p{L}*)(?![\p{L}])/u.test(text)) return "intern";
  if (/(^|[^\p{L}])(senior|sr\.?|lead|principal|старши|водещ|главен)(?![\p{L}])/u.test(text)) return "senior";
  if (/(^|[^\p{L}])(junior|jr\.?|entry|graduate|младши)(?![\p{L}])/u.test(text)) return "junior";
  if (/(^|[^\p{L}])(mid|medior|middle|средно)(?![\p{L}])/u.test(text)) return "mid";
  return "junior";
}
