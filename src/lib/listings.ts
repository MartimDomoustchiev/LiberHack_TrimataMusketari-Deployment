/** Internship and job listings: types, filters and the skills match shown to young people. */
import { todayInSofia } from "@/lib/dates";

export const CATEGORIES = [
  "engineering",
  "data",
  "design",
  "marketing",
  "finance",
  "operations",
  "research",
  "hospitality",
  "education",
  "healthcare",
  "law",
  "media",
] as const;
export type Category = (typeof CATEGORIES)[number];

/** Categories shown first as chips (the most common fields). */
export const TOP_CATEGORIES: Category[] = ["engineering", "data", "design", "marketing", "finance", "hospitality"];

/** Suggestions for the city field and the "by city" footer links (people can type any city). */
export const CITIES = ["София", "Пловдив", "Варна", "Бургас", "Русе", "Стара Загора", "Велико Търново", "Благоевград"];

export const KINDS = ["internship", "job"] as const;
export type Kind = (typeof KINDS)[number];
export const WORKPLACES = ["onsite", "hybrid", "remote"] as const;
export type Workplace = (typeof WORKPLACES)[number];
export const SCHEDULES = ["full_time", "part_time"] as const;
export type Schedule = (typeof SCHEDULES)[number];
export const APPLICATION_STATUSES = ["applied", "viewed", "interview", "offer", "rejected", "withdrawn"] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
/** Statuses an employer can move an application to. */
export const EMPLOYER_STATUSES = ["viewed", "interview", "offer", "rejected"] as const;

export type Listing = {
  id: string;
  employer_id: string;
  /** The company that posts it (migration 78); null only for listings from before companies. */
  company_id?: string | null;
  company: string;
  title: string;
  category: Category;
  kind: Kind;
  city: string;
  workplace: Workplace;
  schedule: Schedule;
  is_summer: boolean;
  paid: boolean;
  pay_text: string;
  term: string;
  who_can_apply: string;
  description: string;
  skills: string[];
  status: "open" | "closed";
  closes_at: string | null;
  created_at: string;
};

export type ListingCard = Pick<
  Listing,
  "id" | "employer_id" | "company" | "title" | "category" | "kind" | "city" | "workplace" | "schedule" | "is_summer" | "paid" | "pay_text" | "skills" | "created_at"
>;

export const LISTING_COLUMNS =
  "id, employer_id, company_id, company, title, category, kind, city, workplace, schedule, is_summer, paid, pay_text, term, who_can_apply, description, skills, status, closes_at, created_at";
export const LISTING_CARD_COLUMNS =
  "id, employer_id, company_id, company, title, category, kind, city, workplace, schedule, is_summer, paid, pay_text, skills, created_at";

export type Application = {
  id: string;
  listing_id: string;
  applicant_id: string;
  cover_letter: string;
  cv: { summary?: string; bullets?: { text: string }[]; skills?: string[] } | null;
  status: ApplicationStatus;
  created_at: string;
  updated_at: string;
};

/** The listings tables don't exist until migration 8 runs: pages show an empty state instead of failing. */
export function isMissingTable(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === "PGRST205" || error.code === "42P01" || /does not exist|schema cache/i.test(error.message ?? "");
}

/** A listing that is open and not past its closing day (Sofia time). */
export function isLive(l: Pick<Listing, "status" | "closes_at">, now = new Date()): boolean {
  return l.status === "open" && (!l.closes_at || l.closes_at >= todayInSofia(now));
}

// ------------------------------------------------------------------ board filters
export type Filters = {
  q: string;
  category: Category | "";
  city: string;
  kind: Kind;
  remote: boolean;
  paid: boolean;
  summer: boolean;
  part: boolean;
  full: boolean;
  page: number;
};

export const PAGE_SIZE = 12;

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

export function parseFilters(sp: Record<string, string | string[] | undefined>): Filters {
  const category = one(sp.category);
  const kind = one(sp.kind);
  const page = Number.parseInt(one(sp.page), 10);
  return {
    q: one(sp.q).trim().slice(0, 80),
    category: (CATEGORIES as readonly string[]).includes(category) ? (category as Category) : "",
    city: one(sp.city).trim().slice(0, 60),
    kind: kind === "job" ? "job" : "internship",
    remote: one(sp.remote) === "1",
    paid: one(sp.paid) === "1",
    summer: one(sp.summer) === "1",
    part: one(sp.part) === "1",
    full: one(sp.full) === "1",
    page: Number.isFinite(page) && page > 1 ? Math.min(page, 500) : 1,
  };
}

/** URL for the board with some filters changed (always back to page 1 unless the page is given). */
export function boardHref(f: Filters, patch: Partial<Filters> = {}): string {
  const next = { ...f, page: 1, ...patch };
  const p = new URLSearchParams();
  if (next.kind === "job") p.set("kind", "job");
  if (next.q) p.set("q", next.q);
  if (next.category) p.set("category", next.category);
  if (next.city) p.set("city", next.city);
  for (const k of ["remote", "paid", "summer", "part", "full"] as const) if (next[k]) p.set(k, "1");
  if (next.page > 1) p.set("page", String(next.page));
  const qs = p.toString();
  return qs ? `/internships?${qs}` : "/internships";
}

/** Characters that would break a PostgREST or() filter or act as ilike wildcards. */
export function safeSearchTerm(q: string): string {
  return q.replace(/[,()*%_\\:."']/g, " ").replace(/\s+/g, " ").trim();
}

/** Words people type for a field ("design", "дизайн", "it") and the category they mean. */
const CATEGORY_ALIASES: Record<string, Category> = {
  engineering: "engineering", programming: "engineering", developer: "engineering", software: "engineering", it: "engineering", инженер: "engineering", инженерство: "engineering", програмиране: "engineering", ит: "engineering",
  data: "data", ai: "data", analytics: "data", данни: "data", анализ: "data",
  design: "design", ux: "design", ui: "design", дизайн: "design",
  marketing: "marketing", sales: "marketing", маркетинг: "marketing", продажби: "marketing",
  finance: "finance", accounting: "finance", финанси: "finance", счетоводство: "finance",
  operations: "operations", logistics: "operations", операции: "operations", логистика: "operations",
  research: "research", science: "research", наука: "research", изследвания: "research",
  hospitality: "hospitality", tourism: "hospitality", hotel: "hospitality", туризъм: "hospitality", хотелиерство: "hospitality",
  education: "education", teaching: "education", образование: "education", обучение: "education",
  healthcare: "healthcare", health: "healthcare", медицина: "healthcare", здраве: "healthcare",
  law: "law", legal: "law", право: "law", юридически: "law",
  media: "media", journalism: "media", медии: "media", журналистика: "media",
};

/**
 * The search words of a query (3+ letters, at most 6) and, for a single word, the category it names.
 * Two-letter words such as "it", "ai" or "ux" would match almost every description as plain text,
 * so they only count when they name a category (then the search is that category).
 */
export function searchWords(q: string): { words: string[]; category: Category | null } {
  const raw = safeSearchTerm(q).toLowerCase().split(" ").filter(Boolean).slice(0, 6);
  const category = raw.length === 1 ? (CATEGORY_ALIASES[raw[0]] ?? null) : null;
  return { words: raw.filter((w) => w.length >= 3), category };
}

/** Result of "add the missing skills to my path". */
export type AddSkillsState = { ok: true; added: number } | { ok?: false; error: string } | undefined;

// ------------------------------------------------------------------ pay text
/** Whole Bulgarian words and phrases employers often type in the pay field, and their English form. */
const PAY_WORDS: [string, string][] = [
  ["на час", "per hour"], ["на ден", "per day"], ["на седмица", "per week"], ["на месец", "per month"], ["на година", "per year"],
  ["месечно", "per month"], ["годишно", "per year"], ["по договаряне", "negotiable"],
  ["бруто", "gross"], ["нето", "net"], ["квартира", "accommodation"], ["храна", "meals"], ["транспорт", "transport"],
  ["бонуси", "bonuses"], ["бонус", "bonus"], ["лв.", "BGN"], ["лв", "BGN"],
];

/**
 * The pay line as shown to a person. Employers type it as free text (often in Bulgarian), so in English
 * mode the common words are translated; text that doesn't match passes through unchanged.
 */
export function formatPay(
  l: { paid: boolean; pay_text: string },
  t: { locale: string; jobs: { unpaid: string } },
  paidFallback: string,
): string {
  if (!l.paid) return t.jobs.unpaid;
  const text = l.pay_text.trim();
  if (!text) return paidFallback;
  if (!t.locale.toLowerCase().startsWith("en")) return text;
  let out = text;
  for (const [bg, en] of PAY_WORDS) {
    const escaped = bg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "giu"), en);
  }
  return out;
}

// ------------------------------------------------------------------ "new" and board query
/** A listing counts as new for this many hours, in the badge and in the count line alike. */
export const NEW_HOURS = 48;

export function isFresh(iso: string, now = Date.now()): boolean {
  return now - Date.parse(iso) < NEW_HOURS * 3_600_000;
}

/** The query methods the board uses; every Supabase filter builder has them. */
type BoardQuery = {
  eq(column: string, value: string | boolean): BoardQuery;
  ilike(column: string, pattern: string): BoardQuery;
  or(filters: string): BoardQuery;
};

/**
 * The board's filters on any listings query, so the list and the "new" count always describe the
 * same set of listings. Search looks in search_text (title, company, city, skills, description...).
 */
export function applyBoardFilters<Q>(query: Q, f: Filters, today: string): Q {
  let q = (query as unknown as BoardQuery)
    .eq("status", "open")
    .eq("kind", f.kind)
    .or(`closes_at.is.null,closes_at.gte.${today}`);
  if (f.category) q = q.eq("category", f.category);
  if (f.city) q = q.ilike("city", `%${safeSearchTerm(f.city)}%`);
  if (f.remote) q = q.eq("workplace", "remote");
  if (f.paid) q = q.eq("paid", true);
  if (f.summer) q = q.eq("is_summer", true);
  if (f.part !== f.full) q = q.eq("schedule", f.part ? "part_time" : "full_time");
  const { words, category } = searchWords(f.q);
  if (words.length === 0) {
    if (category) q = q.eq("category", category);
  } else if (words.length === 1) {
    q = q.or(`search_text.ilike.*${words[0]}*${category ? `,category.eq.${category}` : ""}`);
  } else {
    for (const w of words) q = q.ilike("search_text", `%${w}%`);
  }
  return q as unknown as Q;
}

// ------------------------------------------------------------------ match
const norm = (s: string) => s.trim().toLowerCase();

/**
 * How many of the listing's skills the person already has (from their profile and logged
 * achievements). Deterministic and explainable: no AI, no guessing.
 */
export function skillMatch(listingSkills: string[], mySkills: string[]): { pct: number; have: string[]; missing: string[] } {
  const mine = new Set(mySkills.map(norm).filter(Boolean));
  const seen = new Set<string>();
  const have: string[] = [];
  const missing: string[] = [];
  for (const raw of listingSkills) {
    const k = norm(raw);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    (mine.has(k) ? have : missing).push(raw.trim());
  }
  const total = have.length + missing.length;
  return { pct: total === 0 ? 0 : Math.round((have.length / total) * 100), have, missing };
}

/** "Posted today / yesterday / N days ago", counted in Sofia days. */
export function daysAgo(iso: string, now = new Date()): number {
  const a = todayInSofia(new Date(iso));
  const b = todayInSofia(now);
  return Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000));
}

/** ISO time some hours ago (for "posted since yesterday"). */
export function hoursAgoIso(hours: number, now = Date.now()): string {
  return new Date(now - hours * 3_600_000).toISOString();
}

/** Two letters for a company logo tile. */
export function companyInitials(name: string): string {
  const words = name.replace(/["'„“”]/g, "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
