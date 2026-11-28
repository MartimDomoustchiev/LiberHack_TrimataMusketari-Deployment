import { EVIDENCE_LEVEL, normalizeSkill, type SkillEvidence } from "@/lib/contracts";
import type { ProfileFacts } from "@/lib/linkedin/facts-types";

/**
 * Turns imported profile facts into skill evidence (source "linkedin"), the table the compatibility % is computed from.
 *
 * Level of a skill = EVIDENCE_LEVEL.linkedin (50), raised by
 *   - years of experience whose job title or description mentions the skill: +5 per year, at most +20, and
 *   - endorsements: +2 * log2(1 + endorsements), at most +10,
 * and never above 80 (a profile is a claim, not proof: only lessons, exercises, interviews and certificates go higher).
 *
 * "Mentions" is a heuristic (the skill name as a whole word in the job's title or description): a skill called "Go"
 * can match "Go to market", which is why the bonus is small and the total is capped. Overlapping jobs are merged, so
 * two parallel roles never count the same month twice. Pure: `now` is injected so tests are deterministic.
 */

export const LINKEDIN_MAX_LEVEL = 80;
const MAX_ITEMS = 60;

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The term as a whole word, with Unicode-aware edges (JS `\b` does not work for Cyrillic, and "go" must not match "Google"). */
function termRegex(term: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`, "u");
}

/** Months since year 0 for "YYYY" or "YYYY-MM"; a bare year counts as its first month, or its last when `end` is set. */
function monthIndex(date: string, end: boolean): number | null {
  const m = /^(\d{4})(?:-(\d{2}))?$/.exec(date);
  if (!m) return null;
  const year = Number(m[1]);
  const month = m[2] ? Number(m[2]) - 1 : end ? 11 : 0;
  return year * 12 + month;
}

type Span = { start: number; end: number; text: string };

function spansOf(facts: ProfileFacts, now: Date): Span[] {
  const nowIndex = now.getUTCFullYear() * 12 + now.getUTCMonth();
  const spans: Span[] = [];
  for (const job of facts.experience) {
    if (!job.from) continue; // no start date: the length is unknown
    const start = monthIndex(job.from, false);
    const rawEnd = job.to ? monthIndex(job.to, true) : nowIndex; // no end date: still there
    if (start === null || rawEnd === null || start > nowIndex) continue;
    const end = Math.min(rawEnd, nowIndex);
    if (end < start) continue;
    spans.push({ start, end, text: `${job.title}\n${job.description}`.toLowerCase() });
  }
  return spans;
}

/** Whole months covered by the spans, counting overlapping months once. */
function coveredMonths(spans: Span[]): number {
  const sorted = [...spans].sort((a, b) => a.start - b.start);
  let total = 0;
  let curStart = -1;
  let curEnd = -2;
  for (const s of sorted) {
    if (s.start > curEnd + 1 || curEnd < curStart) {
      if (curEnd >= curStart) total += curEnd - curStart + 1;
      curStart = s.start;
      curEnd = s.end;
    } else if (s.end > curEnd) {
      curEnd = s.end;
    }
  }
  if (curEnd >= curStart) total += curEnd - curStart + 1;
  return total;
}

/** Years of experience that mention the skill (by any of its names). */
export function yearsMentioning(facts: ProfileFacts, names: string[], now: Date = new Date()): number {
  const terms = [...new Set(names.map((n) => n.trim().toLowerCase()).filter((n) => n.length >= 2))];
  if (terms.length === 0) return 0;
  const regexes = terms.map(termRegex);
  const matching = spansOf(facts, now).filter((span) => regexes.some((re) => re.test(span.text)));
  return coveredMonths(matching) / 12;
}

/** The level for one skill; always between EVIDENCE_LEVEL.linkedin and LINKEDIN_MAX_LEVEL. */
export function linkedinLevel(years: number, endorsements: number): number {
  const safe = (n: number) => (Number.isFinite(n) ? Math.max(0, n) : 0); // NaN and Infinity count as nothing
  const yearsBonus = Math.min(20, Math.round(safe(years) * 5));
  const endorsementBonus = Math.min(10, Math.floor(Math.log2(1 + safe(endorsements)) * 2));
  return Math.max(EVIDENCE_LEVEL.linkedin, Math.min(LINKEDIN_MAX_LEVEL, EVIDENCE_LEVEL.linkedin + yearsBonus + endorsementBonus));
}

export function factsToEvidence(facts: ProfileFacts, now: Date = new Date()): SkillEvidence[] {
  const best = new Map<string, SkillEvidence>();
  for (const skill of facts.skills) {
    const name = skill.name.trim();
    if (!name || name.length > 60) continue;
    const key = normalizeSkill(name);
    if (!key) continue;
    const years = yearsMentioning(facts, [name, key], now);
    const level = linkedinLevel(years, skill.endorsements);
    const known = best.get(key);
    if (!known || level > known.level) best.set(key, { skill: key, level, source: "linkedin", refId: null });
  }
  return [...best.values()].sort((a, b) => b.level - a.level).slice(0, MAX_ITEMS);
}
