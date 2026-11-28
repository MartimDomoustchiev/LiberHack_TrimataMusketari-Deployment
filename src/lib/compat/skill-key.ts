import { normalizeSkill, type SkillKey } from "@/lib/contracts";

/** Normalize incoming skill names and reject empty or oversized keys. */
export function toSkillKey(raw: unknown, maxChars: number): SkillKey | null {
  if (typeof raw !== "string") return null;
  if (Object.hasOwn(Object.prototype, raw.normalize("NFKC").trim().toLowerCase())) return null;
  const key = normalizeSkill(raw);
  return key.length > 0 && key.length <= maxChars ? key : null;
}
