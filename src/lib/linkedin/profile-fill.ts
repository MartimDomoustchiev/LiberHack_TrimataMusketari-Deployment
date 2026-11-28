import { normalizeSkill } from "@/lib/contracts";
import type { ProfileFacts } from "@/lib/linkedin/facts-types";

/**
 * Which EMPTY profile fields an import may fill (headline, city, declared skills). What the user typed is never
 * overwritten: a field that already has text is left alone. Pure; the caller moderates the result before it is saved,
 * because these three fields are public.
 */

export type ProfileFields = { headline: string; city: string; declared_skills: string[] };
export type ProfileFill = Partial<ProfileFields>;
export type FillField = "headline" | "city" | "skills";

// the same limits the profile form and the database use (headline <= 120 in the form, city <= 80, skills 20 x 40)
export const FILL_HEADLINE_MAX = 120;
export const FILL_CITY_MAX = 80;
export const FILL_SKILL_MAX = 40;
export const FILL_SKILLS_COUNT = 12;

/** A region or metro area is not a city: "Greater Sofia Metropolitan Area". */
const AREA_WORD = /\b(area|region|metropolitan|metro|province|county|district)\b|област|район|регион/iu;

/**
 * "Sofia, Sofia City, Bulgaria" -> "Sofia". LinkedIn writes "City, Region, Country", so the first part is only a city
 * when there are at least two parts: a lone "Bulgaria" (a country) or "Greater Sofia Metropolitan Area" (a region)
 * would otherwise end up in the PUBLIC city field. Such a location gives "" (the field stays empty).
 */
export function cityFromLocation(location: string): string {
  const parts = location.split(",").map((p) => p.replace(/\s+/g, " ").trim());
  if (parts.filter(Boolean).length < 2) return "";
  const first = parts[0] ?? "";
  if (AREA_WORD.test(first)) return "";
  return first.slice(0, FILL_CITY_MAX).trim();
}

/** The most endorsed skills first (ties keep the profile's own order), without commas, so the "a, b, c" field reads back right. */
export function pickDeclaredSkills(skills: ProfileFacts["skills"]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const ranked = skills.map((s, index) => ({ s, index })).sort((a, b) => b.s.endorsements - a.s.endorsements || a.index - b.index);
  for (const { s } of ranked) {
    const name = s.name.replace(/[,;]+/g, " ").replace(/\s+/g, " ").trim();
    const key = normalizeSkill(name);
    if (!key || name.length > FILL_SKILL_MAX || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length >= FILL_SKILLS_COUNT) break;
  }
  return out;
}

export function planProfileFill(current: ProfileFields, facts: ProfileFacts): ProfileFill {
  const fill: ProfileFill = {};
  if (!current.headline.trim() && facts.headline) {
    const headline = facts.headline.slice(0, FILL_HEADLINE_MAX).trim();
    if (headline) fill.headline = headline;
  }
  if (!current.city.trim() && facts.location) {
    const city = cityFromLocation(facts.location);
    if (city) fill.city = city;
  }
  if (current.declared_skills.length === 0) {
    const skills = pickDeclaredSkills(facts.skills);
    if (skills.length > 0) fill.declared_skills = skills;
  }
  return fill;
}

/** Every text in a fill, for the moderation check. */
export function fillTexts(fill: ProfileFill): string[] {
  return [fill.headline, fill.city, fill.declared_skills?.join(", ")].filter((x): x is string => Boolean(x));
}

export function filledFields(fill: ProfileFill): FillField[] {
  const out: FillField[] = [];
  if (fill.headline) out.push("headline");
  if (fill.city) out.push("city");
  if (fill.declared_skills?.length) out.push("skills");
  return out;
}
