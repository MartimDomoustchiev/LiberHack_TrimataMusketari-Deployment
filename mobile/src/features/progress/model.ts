import type { Language } from '@/lib/i18n';
import { sofiaDate } from '@/lib/progress';

/** The endorser columns the website's profile page embeds (src/app/profile/[id]/page.tsx). */
export type Endorser = {
  id: string;
  role: string;
  full_name: string;
  headline: string;
  avatar_path: string | null;
  is_anonymous: boolean;
};

export type Endorsement = {
  id: string;
  achievement_id: string;
  endorser_id: string;
  comment: string;
  created_at: string;
  endorser: Endorser | null;
};

export type Achievement = {
  id: string;
  user_id: string;
  step_id: string | null;
  title: string;
  description: string;
  skills: string[];
  achieved_on: string;
  proof_url: string | null;
  endorsements: Endorsement[] | null;
};

export type PathStep = {
  id: string;
  path_id: string;
  position: number;
  title: string;
  description: string;
  done: boolean;
};

/** The website's limits (maxLength on its forms and str(formData, key, max) in the actions). */
export const LIMITS = {
  achievementTitle: 100,
  achievementDescription: 600,
  skills: 400,
  proof: 300,
  stepTitle: 80,
  stepDescription: 400,
  dream: 120,
} as const;

/** Same rule as isAnonymousTo() in src/lib/anonymous.ts: employers and yourself are never hidden. */
export function isAnonymousTo(who: Endorser, viewerId: string) {
  return who.is_anonymous && who.role !== 'employer' && who.id !== viewerId;
}

/** "Name, headline" as on the website's profile page; the label alone when the endorser is hidden or gone. */
export function endorsementByline(
  who: Endorser | null,
  viewerId: string,
  labels: { anonymous: string; member: string },
) {
  if (!who) return labels.member;
  if (isAnonymousTo(who, viewerId)) return labels.anonymous;
  return [who.full_name || labels.member, who.headline].filter(Boolean).join(', ');
}

export type Draft = {
  title: string;
  description: string;
  skills: string;
  achieved_on: string;
  proof_url: string;
  step_id: string;
};

export function achievementDraft(item?: Achievement, stepId = '', today = sofiaDate(new Date())): Draft {
  return {
    title: item?.title ?? '',
    description: item?.description ?? '',
    skills: item ? item.skills.join(', ') : '',
    achieved_on: item?.achieved_on ?? today,
    proof_url: item?.proof_url ?? '',
    step_id: item ? item.step_id ?? '' : stepId,
  };
}

/** Mirrors csv(str(formData, "skills", 400), 10) on the website: trimmed, deduplicated, at most 10 of 40 chars. */
export function skillChips(input: string) {
  const unique = new Map<string, string>();
  for (const part of input.trim().slice(0, LIMITS.skills).split(',')) {
    const skill = part.trim().slice(0, 40);
    const key = skill.toLowerCase();
    if (skill && !unique.has(key)) unique.set(key, skill);
    if (unique.size === 10) break;
  }
  return [...unique.values()];
}

/** Same check as httpUrlOrNull() on the website. */
export function isProofLink(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** A real calendar day in YYYY-MM-DD form (2026-02-30 is not). */
export function isCalendarDay(value: string) {
  if (!DATE_ONLY.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export type DraftError = 'titleError' | 'dateError' | 'urlError';

/** Checks the website makes (or silently corrects), so the person sees them before sending. */
export function achievementError(draft: Draft, today = sofiaDate(new Date())): DraftError | null {
  if (draft.title.trim().length < 2) return 'titleError';
  const day = draft.achieved_on.trim();
  if (!isCalendarDay(day) || day > today) return 'dateError';
  const proof = draft.proof_url.trim();
  if (proof && !isProofLink(proof)) return 'urlError';
  return null;
}

/**
 * The form fields addAchievement / updateAchievement read. updateAchievement ignores step_id
 * (an achievement's step link is set when it is logged), so it is only sent for a new one.
 */
export function achievementFields(draft: Draft, id?: string): Record<string, string> {
  const fields: Record<string, string> = {
    title: draft.title.trim(),
    description: draft.description.trim(),
    skills: draft.skills.trim(),
    achieved_on: draft.achieved_on.trim(),
    proof_url: draft.proof_url.trim(),
  };
  if (id) fields.id = id;
  else fields.step_id = draft.step_id;
  return fields;
}

/** Newest month first, newest achievement first inside a month. */
export function byMonth<T extends { achieved_on: string }>(items: T[]): [string, T[]][] {
  const months = new Map<string, T[]>();
  const sorted = [...items].sort((a, b) => b.achieved_on.localeCompare(a.achieved_on));
  for (const item of sorted) {
    const month = item.achieved_on.slice(0, 7);
    const group = months.get(month);
    if (group) group.push(item);
    else months.set(month, [item]);
  }
  return [...months.entries()];
}

function locale(language: Language) {
  return language === 'bg' ? 'bg-BG' : 'en-GB';
}

/** "25 Nov 2026" like formatDay() on the website; a plain date is never shifted by time zones. */
export function dayLabel(day: string, language: Language) {
  if (!isCalendarDay(day)) return day;
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(locale(language), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** "November 2026" / "Ноември 2026 г." for a YYYY-MM month key. */
export function monthLabel(month: string, language: Language) {
  if (!isCalendarDay(`${month}-01`)) return month;
  const text = new Date(`${month}-01T00:00:00Z`).toLocaleDateString(locale(language), {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return text.charAt(0).toLocaleUpperCase(locale(language)) + text.slice(1);
}

/** Same as stepLang() in src/lib/paths.ts on the website. */
export function stepLanguage(step: { title: string; description: string }): Language | null {
  const text = `${step.title} ${step.description}`;
  const cyrillic = (text.match(/\p{Script=Cyrillic}/gu) ?? []).length;
  const latin = (text.match(/[A-Za-z]/g) ?? []).length;
  if (cyrillic + latin === 0) return null;
  if (cyrillic / (cyrillic + latin) >= 0.4) return 'bg';
  if (cyrillic === 0 && latin >= 3) return 'en';
  return null;
}

/** How many steps are clearly in another language than the app (stepsToTranslate on the website). */
export function stepsToTranslate(steps: { title: string; description: string }[], language: Language) {
  return steps.filter(step => {
    const found = stepLanguage(step);
    return found !== null && found !== language;
  }).length;
}

/** The step the person is on: the first one not done (the website's "Next up"). */
export function nextStepId(steps: { id: string; done: boolean }[]) {
  return steps.find(step => !step.done)?.id ?? null;
}

/** Applies done ticks that are still being saved, so the list reacts at once. */
export function withPendingDone<T extends { id: string; done: boolean }>(
  steps: T[],
  pending: Record<string, boolean>,
) {
  return steps.map(step => (step.id in pending ? { ...step, done: pending[step.id] } : step));
}

/** The achievements linked to each step, by step id. */
export function linkedByStep(achievements: { id: string; step_id: string | null; title: string }[]) {
  const map = new Map<string, { id: string; title: string }[]>();
  for (const item of achievements) {
    if (!item.step_id) continue;
    const list = map.get(item.step_id) ?? [];
    list.push({ id: item.id, title: item.title });
    map.set(item.step_id, list);
  }
  return map;
}

/** regeneratePath on the website refuses a dream shorter than 3 characters. */
export function isDreamTooShort(dream: string) {
  return dream.trim().length < 3;
}

/** updateStep / addStep refuse a title shorter than 2 characters. */
export function isStepTitleTooShort(title: string) {
  return title.trim().length < 2;
}
