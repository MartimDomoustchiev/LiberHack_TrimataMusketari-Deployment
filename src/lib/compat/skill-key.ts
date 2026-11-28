import { normalizeSkill, type SkillKey } from "@/lib/compat/contracts-shim";

/**
 * A skill name from outside (a model, a scraper, the database, the user) -> a skill key, or null when it is not usable.
 *
 * Why this exists: the Day 0 stand-in `normalizeSkill` folds synonyms with a lookup in a plain object, so names such as
 * "constructor", "toString" or "__proto__" come back as a FUNCTION or an object instead of a string. A requirement
 * keyed by that would crash a render ("Functions are not valid as a React child") and vanish from JSON. Everything in
 * this area goes through here, so only a real, non-empty string is ever accepted as a skill key.
 * (The root cause is in `contracts-shim.ts`, which is Martin's file; the real contracts should use `Object.hasOwn` or a Map.)
 */
export function toSkillKey(raw: unknown, maxChars: number): SkillKey | null {
  if (typeof raw !== "string") return null;
  const key: unknown = normalizeSkill(raw);
  if (typeof key !== "string" || key === "" || key.length > maxChars) return null;
  return key as SkillKey;
}
