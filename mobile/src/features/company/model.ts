/**
 * "My company" in the app (website: src/app/company/page.tsx, src/components/listing-form.tsx and saveListing /
 * setListingStatus / deleteListing in src/app/actions/listings.ts). Pure logic only, unit-tested in
 * tests/company-model.test.ts. The website's server actions do the real checks; the app checks the same limits first
 * so people see the problem next to the box.
 */
import { CATEGORIES, isLive, type Category, type Kind, type Listing, type Schedule, type Workplace } from '@/features/internships/listings';

/** The limits saveListing cuts to (str(formData, key, max)). */
export const LIMITS = { title: 120, city: 60, term: 60, payText: 60, whoCanApply: 200, skills: 600, description: 5000 } as const;
export const MIN_TITLE = 3;
export const MIN_DESCRIPTION = 30;

export type ListingDraft = {
  title: string; category: Category | ''; kind: Kind; city: string; workplace: Workplace; schedule: Schedule;
  term: string; paid: boolean; payText: string; isSummer: boolean; closesAt: string; whoCanApply: string;
  skills: string; description: string;
};

export function emptyDraft(): ListingDraft {
  return {
    title: '', category: '', kind: 'internship', city: '', workplace: 'onsite', schedule: 'full_time', term: '',
    paid: true, payText: '', isSummer: false, closesAt: '', whoCanApply: '', skills: '', description: '',
  };
}

export function draftFromListing(l: Listing): ListingDraft {
  return {
    title: l.title, category: (CATEGORIES as readonly string[]).includes(l.category) ? l.category : '', kind: l.kind,
    city: l.city ?? '', workplace: l.workplace, schedule: l.schedule, term: l.term ?? '', paid: l.paid,
    payText: l.pay_text ?? '', isSummer: l.is_summer, closesAt: l.closes_at ?? '', whoCanApply: l.who_can_apply ?? '',
    skills: (l.skills ?? []).join(', '), description: l.description ?? '',
  };
}

export type Problem = 'title' | 'category' | 'description' | 'closes' | null;

/** The same checks as saveListing; `today` is the Sofia calendar day (YYYY-MM-DD). */
export function listingProblem(draft: ListingDraft, today: string): Problem {
  if (draft.title.trim().length < MIN_TITLE) return 'title';
  if (!draft.category) return 'category';
  if (draft.description.trim().length < MIN_DESCRIPTION) return 'description';
  const day = draft.closesAt.trim();
  if (day) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(`${day}T00:00:00Z`)) || day < today) return 'closes';
  }
  return null;
}

/** The form fields exactly as the website's form sends them; a checkbox is "on" or left out. */
export function listingFields(draft: ListingDraft, id?: string): Record<string, string> {
  const fields: Record<string, string> = {
    title: draft.title.trim(), category: draft.category, kind: draft.kind, city: draft.city.trim(),
    workplace: draft.workplace, schedule: draft.schedule, term: draft.term.trim(), pay_text: draft.paid ? draft.payText.trim() : '',
    closes_at: draft.closesAt.trim(), who_can_apply: draft.whoCanApply.trim(), skills: draft.skills.trim(),
    description: draft.description.trim(),
  };
  if (draft.paid) fields.paid = 'on';
  if (draft.isSummer) fields.is_summer = 'on';
  if (id) fields.id = id;
  return fields;
}

/**
 * What the website answers with after saving, closing, reopening or deleting a listing: a redirect to
 * /company?notice=published|saved|closed|reopened|deleted, or /company?error=limit|save|delete.
 */
export type Outcome = { kind: 'notice' | 'error'; key: string } | null;
export function outcomeFromRedirect(path: string): Outcome {
  const query = path.split('?')[1] ?? '';
  const params = new URLSearchParams(query.split('#')[0]);
  const notice = params.get('notice');
  if (notice) return { kind: 'notice', key: notice };
  const error = params.get('error');
  if (error) return { kind: 'error', key: error };
  return path.startsWith('/company') ? { kind: 'notice', key: 'saved' } : null;
}

/** How many different people wrote about each listing (the website counts distinct senders). */
export function conversationCounts(messages: readonly { listing_id: string | null; sender_id: string }[]) {
  const senders = new Map<string, Set<string>>();
  for (const m of messages) {
    if (!m.listing_id) continue;
    senders.set(m.listing_id, (senders.get(m.listing_id) ?? new Set()).add(m.sender_id));
  }
  return new Map([...senders].map(([id, set]) => [id, set.size]));
}

export function listingState(l: Pick<Listing, 'status' | 'closes_at'>, now = new Date()): 'open' | 'expired' | 'closed' {
  if (isLive(l, now)) return 'open';
  return l.status === 'open' ? 'expired' : 'closed';
}
