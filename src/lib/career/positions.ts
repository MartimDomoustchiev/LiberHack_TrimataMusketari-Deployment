/**
 * Recommended positions and "you can probably apply now" (PARALLEL_PLAN.md DEN-4, F10).
 *
 * Pure logic plus database loaders that take the Supabase client as an argument. There is NO "server-only"
 * and no Next.js import here, so the tests can import it. The server wiring (who is signed in, the AI helpers
 * and `saveJobProfile`) lives in `src/components/career/positions-section.tsx`.
 *
 * Everything that reads a v3 table (path_chapters, path_steps.chapter_id, chapter_interviews, job_profiles)
 * treats "table or column missing" as "not ready yet" and returns an empty result (execution.md §4), because the
 * Day 0 migration has not been applied when this code deploys.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { isNotReady } from "@/lib/career/db";
import { compatibility, hasRequirements } from "@/lib/compat/engine";
import {
  MAX_LABEL_CHARS,
  MAX_SKILL_CHARS,
  cleanText,
  defaultMinLevel,
  sanitizeRequirements as sanitizeCoreRequirements,
} from "@/lib/compat/requirements-core";
import { JOB_LEVELS, type Compat, type JobLevel, type JobProfile, type Requirement, type SkillKey } from "@/lib/compat/contracts-shim";
import { toSkillKey } from "@/lib/compat/skill-key";
import { todayInSofia } from "@/lib/dates";
import { LISTING_COLUMNS, isLive, type Listing } from "@/lib/listings";

// ---------------------------------------------------------------- tuning (documented choices, change them in one place)

/** "You can probably apply now" needs at least this compatibility (PARALLEL_PLAN.md DEN-4). */
export const APPLY_NOW_MIN_PERCENT = 70;
/**
 * A position needs at least this much to sit under "Recommended for you". A tuning choice: 40 is where the match
 * pill turns from "weak" to "partial" (see position-card.tsx), so nothing the screen itself shows as a weak match is
 * called a recommendation. Below it the listing is just not suggested (it is still on the board).
 */
export const RECOMMEND_MIN_PERCENT = 40;
/** Our listings only carry a plain skills list (no "must have" marker), so every skill counts the same: "important". */
export const LISTING_REQUIREMENT_WEIGHT = 2;
/**
 * The level a listing's skill must reach, by the listing's level. It is the SAME scale the requirement extractor uses
 * (`defaultMinLevel`: intern 40, junior 50, mid 60, senior 70), so one job gets the same requirements whichever way
 * they were made. Evidence the platform really records can get there: LinkedIn 50, an achievement 55, an exercise 60
 * (EVIDENCE_LEVEL); a lesson alone (35) counts as most of the way.
 */
export const LISTING_MIN_LEVEL: Record<JobLevel, number> = {
  intern: defaultMinLevel("intern"),
  junior: defaultMinLevel("junior"),
  mid: defaultMinLevel("mid"),
  senior: defaultMinLevel("senior"),
};
export const MAX_REQUIREMENTS = 12;
/** How many of the newest live listings are scored. */
export const LISTING_SCAN_LIMIT = 40;
/** How many times the model may be asked about a listing that has no skills of its own, per page view. */
export const MAX_NEW_PROFILES_PER_VIEW = 3;
/** How many new profiles are written to `job_profiles` per page view (listings with their own skills need no model but are still a write). */
export const MAX_SAVES_PER_VIEW = 12;

// ---------------------------------------------------------------- levels and the readiness rule (pure)

const LEVEL_RANK: Record<JobLevel, number> = { intern: 0, junior: 1, mid: 2, senior: 3 };

export function isJobLevel(value: unknown): value is JobLevel {
  return typeof value === "string" && (JOB_LEVELS as readonly string[]).includes(value);
}

/** An internship asks for the first chapter (intern or above), an entry-level job for one tagged junior or above. */
export function listingLevel(kind: string): JobLevel {
  return kind === "job" ? "junior" : "intern";
}

/** One chapter of the user's path (Aleksandar's `path_chapters`) and whether it is finished. */
export type ChapterProgress = { id: string; level: JobLevel; done: boolean; position: number; title: string };

/**
 * The readiness rule. "You can probably apply now" shows only when ALL of these hold:
 * - some FINISHED chapter is tagged with the listing's level or above (an internship: intern or above, a junior
 *   job: junior or above, so finishing chapter 1 tagged intern opens internships but not junior jobs),
 * - the listing has requirements to compare against, and
 * - the compatibility is at least 70.
 */
export function canApplyNow(input: { level: JobLevel; percent: number; hasRequirements: boolean; chapters: readonly ChapterProgress[] }): boolean {
  if (!input.hasRequirements || !(input.percent >= APPLY_NOW_MIN_PERCENT)) return false;
  const need = LEVEL_RANK[input.level];
  return input.chapters.some((c) => c.done && isJobLevel(c.level) && LEVEL_RANK[c.level] >= need);
}

// ---------------------------------------------------------------- chapters from database rows (pure)

export type ChapterRow = { id?: unknown; position?: unknown; level?: unknown; title?: unknown };
export type StepRow = { chapter_id?: unknown; done?: unknown };

/**
 * Turns the raw rows into ChapterProgress. A chapter with an unknown level is dropped.
 *
 * The rule follows the plan (PARALLEL_PLAN.md journey step 5 and MAR-3): finishing the steps only OPENS the chapter's
 * interview, and a PASS is what marks the chapter done (a test-out chapter is finished by the interview alone).
 * - `passedInterviews` is the set of chapter ids whose interview was passed. When it is given (the
 *   `chapter_interviews` table exists), a chapter is done ONLY if it is in that set, however many steps are done.
 * - `passedInterviews` is null only while that table does not exist yet (the Day 0 migration is not applied, so
 *   there is no interview to pass): then and only then all steps done count as done.
 * When Martin's `chapterStatus()` lands, use its `done` instead.
 */
export function chapterProgressFromRows(chapters: readonly ChapterRow[], steps: readonly StepRow[], passedInterviews: ReadonlySet<string> | null): ChapterProgress[] {
  const counts = new Map<string, { total: number; done: number }>();
  for (const s of steps) {
    if (typeof s.chapter_id !== "string") continue;
    const c = counts.get(s.chapter_id) ?? { total: 0, done: 0 };
    c.total += 1;
    if (s.done === true) c.done += 1;
    counts.set(s.chapter_id, c);
  }
  const out: ChapterProgress[] = [];
  chapters.forEach((row, index) => {
    if (typeof row.id !== "string" || !row.id || !isJobLevel(row.level)) return;
    const c = counts.get(row.id) ?? { total: 0, done: 0 };
    const done = passedInterviews ? passedInterviews.has(row.id) : c.total > 0 && c.done === c.total;
    out.push({
      id: row.id,
      level: row.level,
      done,
      position: typeof row.position === "number" && Number.isFinite(row.position) ? row.position : index,
      title: typeof row.title === "string" ? row.title.trim().slice(0, 120) : "",
    });
  });
  return out.sort((a, b) => a.position - b.position);
}

/**
 * The user's chapters and which are finished. Reads only THIS user's path through the given client (row level
 * security applies; `paths_select` also lets people see other discoverable users' paths, so the user_id filter is
 * required). Returns [] when the v3 tables do not exist yet, so the "apply now" row just does not appear.
 */
export async function loadChapterProgress(supabase: SupabaseClient, userId: string): Promise<ChapterProgress[]> {
  try {
    const { data: path, error: pathError } = await supabase.from("paths").select("id").eq("user_id", userId).maybeSingle();
    if (pathError || !path) return [];
    const { data: chapters, error: chaptersError } = await supabase
      .from("path_chapters")
      .select("id, position, level, title")
      .eq("path_id", path.id)
      .order("position", { ascending: true });
    if (chaptersError) {
      if (!isNotReady(chaptersError)) console.error("[positions] chapters failed:", chaptersError.code);
      return [];
    }
    if (!chapters || chapters.length === 0) return [];
    const ids = chapters.map((c) => c.id as string);
    const [stepsRes, interviewsRes] = await Promise.all([
      supabase.from("path_steps").select("chapter_id, done").eq("path_id", path.id).in("chapter_id", ids),
      supabase.from("chapter_interviews").select("chapter_id").eq("user_id", userId).eq("passed", true).in("chapter_id", ids),
    ]);
    // null = the interview table does not exist yet (steps alone decide); a set = it exists and only a pass counts
    let passed: Set<string> | null = null;
    if (!interviewsRes.error) {
      passed = new Set((interviewsRes.data ?? []).map((r) => r.chapter_id as string));
    } else if (!isNotReady(interviewsRes.error)) {
      // an unexpected error: "you can probably apply now" is a positive claim, so without a readable answer nothing counts as passed
      console.error("[positions] interviews failed:", interviewsRes.error.code);
      passed = new Set();
    }
    return chapterProgressFromRows(chapters, stepsRes.error ? [] : (stepsRes.data ?? []), passed);
  } catch (err) {
    console.error("[positions] chapters failed:", err instanceof Error ? err.name : "error");
    return [];
  }
}

// ---------------------------------------------------------------- listings -> requirements -> JobProfile (pure)

/** The stable key a listing's cached JobProfile is saved under (`job_profiles.url`, unique). */
export function listingUrlKey(listingId: string): string {
  return `/internships/${listingId}`;
}

/**
 * A listing's own skills list as requirements: normalized, de-duplicated, at most 12, all weight "important".
 * It follows the SAME rules as the extractor's cleaner (`sanitizeRequirements` in requirements-core: text cleaned, a skill
 * over 40 characters or without a letter or digit is dropped), so what is saved under the listing's url key can
 * be compared with the listing's skills again (`isCachedFresh`).
 */
export function skillsToRequirements(skills: readonly string[], level: JobLevel): Requirement[] {
  const seen = new Set<string>();
  const out: Requirement[] = [];
  for (const raw of skills) {
    // toSkillKey accepts only a real string key: employer text such as "constructor" or "__proto__" makes the stand-in
    // normalizeSkill return a function or an object, which would crash the ranking later
    const skill = toSkillKey(cleanText(raw, 120), MAX_SKILL_CHARS);
    if (!skill || !/[\p{L}\p{N}]/u.test(skill) || seen.has(skill)) continue;
    seen.add(skill);
    out.push({ skill, label: cleanText(raw, MAX_LABEL_CHARS) || skill, weight: LISTING_REQUIREMENT_WEIGHT, minLevel: LISTING_MIN_LEVEL[level] });
    if (out.length >= MAX_REQUIREMENTS) break;
  }
  return out;
}

/**
 * Cleans requirements that come from outside (the cached `job_profiles.requirements` jsonb, or what the extractor returned)
 * with the extractor's own cleaner, so there is one set of rules: unknown shapes dropped, skills normalized, weight 1-3,
 * minLevel 1-100 (missing: the level's default), the more important duplicate wins, most important first, at most 12.
 */
export function sanitizeRequirements(raw: unknown, level?: JobLevel): Requirement[] {
  return sanitizeCoreRequirements(raw, { level, max: MAX_REQUIREMENTS });
}

export function listingToJobProfile(listing: Pick<Listing, "id" | "title" | "company" | "city" | "kind">, requirements: Requirement[]): Omit<JobProfile, "id"> {
  return {
    source: "listing",
    title: cleanText(listing.title, 120),
    company: cleanText(listing.company, 120) || null,
    city: cleanText(listing.city, 80) || null,
    url: listingUrlKey(listing.id),
    level: listingLevel(listing.kind),
    requirements,
  };
}

/** A row of `job_profiles` (or anything that looks like one) -> JobProfile, or null. Tolerant on purpose. */
export function parseCachedProfile(row: unknown): JobProfile | null {
  if (!row || typeof row !== "object") return null;
  const o = row as Record<string, unknown>;
  if (typeof o.id !== "string" || !o.id || typeof o.url !== "string" || typeof o.title !== "string" || !isJobLevel(o.level)) return null;
  if (o.source !== "listing") return null;
  return {
    id: o.id,
    source: "listing",
    title: o.title,
    company: typeof o.company === "string" ? o.company : null,
    city: typeof o.city === "string" ? o.city : null,
    url: o.url,
    level: o.level,
    requirements: sanitizeRequirements(o.requirements, o.level),
  };
}

/**
 * Is the saved profile still about this listing? It is not when the title or level changed, or when the listing
 * now names a skill the profile does not have. (A skill the employer REMOVED stays in the profile until the title
 * changes; the saved profile may also hold extra skills read from the description.)
 */
export function isCachedFresh(cached: JobProfile, listing: Pick<Listing, "title" | "kind" | "skills">): boolean {
  const level = listingLevel(listing.kind);
  // the saver cleans the title (spaces collapsed, at most 120 characters), so compare it cleaned the same way
  if (cached.title !== cleanText(listing.title, 120) || cached.level !== level) return false;
  const have = new Set(cached.requirements.map((r) => r.skill));
  return skillsToRequirements(listing.skills, level).every((r) => have.has(r.skill));
}

// ---------------------------------------------------------------- database loaders (client passed in)

function isListing(row: unknown): row is Listing {
  if (!row || typeof row !== "object") return false;
  const o = row as Record<string, unknown>;
  return (
    typeof o.id === "string" &&
    typeof o.title === "string" &&
    typeof o.company === "string" &&
    (o.kind === "internship" || o.kind === "job") &&
    typeof o.created_at === "string"
  );
}

/** The newest live listings (open, not past their closing day), as the signed-in user's client can see them. */
export async function loadLiveListings(supabase: SupabaseClient, limit = LISTING_SCAN_LIMIT, now = new Date()): Promise<Listing[]> {
  const today = todayInSofia(now);
  const { data, error } = await supabase
    .from("listings")
    .select(LISTING_COLUMNS)
    .eq("status", "open")
    .or(`closes_at.is.null,closes_at.gte.${today}`)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) {
    // a missing table (before the listings migration) is not worth a log line
    if (!isNotReady(error)) console.error("[positions] listings failed:", error.code);
    return [];
  }
  return (data ?? [])
    .filter(isListing)
    .map((l) => ({ ...l, city: l.city ?? "", description: l.description ?? "", skills: Array.isArray(l.skills) ? l.skills.filter((s): s is string => typeof s === "string") : [] }))
    .filter((l) => isLive(l, now));
}

/** Listings this user already applied to (a withdrawn application does not count): they are not suggested again. */
export async function loadAppliedListingIds(supabase: SupabaseClient, userId: string): Promise<Set<string>> {
  const { data, error } = await supabase.from("applications").select("listing_id, status").eq("applicant_id", userId);
  if (error) return new Set();
  return new Set((data ?? []).filter((r) => r.status !== "withdrawn" && typeof r.listing_id === "string").map((r) => r.listing_id as string));
}

export type CachedProfiles = {
  /** false when `job_profiles` does not exist yet (or could not be read): then no AI and no saving at all. */
  ready: boolean;
  /** listing id -> its saved profile */
  profiles: Map<string, JobProfile>;
};

/** One batched read of the saved profiles of these listings (job_profiles has no personal data; any signed-in user may read it). */
export async function loadCachedProfiles(supabase: SupabaseClient, listings: readonly Pick<Listing, "id">[]): Promise<CachedProfiles> {
  if (listings.length === 0) return { ready: true, profiles: new Map() };
  const byKey = new Map(listings.map((l) => [listingUrlKey(l.id), l.id]));
  const { data, error } = await supabase
    .from("job_profiles")
    .select("id, source, title, company, city, url, level, requirements")
    .in("url", [...byKey.keys()]);
  if (error) {
    if (!isNotReady(error)) console.error("[positions] job_profiles failed:", error.code);
    return { ready: false, profiles: new Map() };
  }
  const profiles = new Map<string, JobProfile>();
  for (const row of data ?? []) {
    const profile = parseCachedProfile(row);
    const listingId = profile?.url ? byKey.get(profile.url) : undefined;
    if (profile && listingId) profiles.set(listingId, profile);
  }
  return { ready: true, profiles };
}

// ---------------------------------------------------------------- a JobProfile for every listing

/** What reading a listing that has no skills of its own came back with. */
export type Extraction = {
  requirements: Requirement[];
  /** The model was really asked (this, and only this, uses up the per-view budget: a saved answer or a refused quota does not). */
  usedModel: boolean;
  /** The model may not be asked right now (quota used up, or it has just been silent): stop asking for the rest of this view. */
  blocked: boolean;
};
export type ExtractFn = (input: { title: string; description: string | null; level: JobLevel }) => Promise<Extraction>;
export type SaveFn = (profile: Omit<JobProfile, "id">) => Promise<JobProfile | null>;
export type ProfileDeps = {
  /** Reads the description of a listing without skills (may call the AI). Leave it out and no AI is ever called. */
  extract?: ExtractFn;
  /** Saves a profile under its url key. Leave it out and nothing is written. */
  save?: SaveFn;
  /** How many times the model may be asked per view (default 3). */
  maxNew?: number;
  /** How many profiles may be written per view (default 12). */
  maxSaves?: number;
};

/**
 * A JobProfile for each listing, keyed by listing id.
 * - A saved profile that is still about the listing is used as it is.
 * - Otherwise the profile is built from the listing's own skills (no model is needed for that). When the saved table is
 *   ready AND `save` is given, up to `maxSaves` of them are written, so each listing is built once while its saved
 *   profile stays fresh.
 * - A listing WITHOUT usable skills needs `extract`. The budget is MODEL CALLS (`maxNew`, default 3), not listings: the
 *   extractor says whether it really asked the model, so an answer it had saved (including "found nothing") costs
 *   nothing, and one stuck listing cannot starve the ones behind it. It stops as soon as the extractor says it is
 *   blocked (quota used up, or the model has just been silent), so a refused quota is not asked 30 more times.
 *   A listing that yields nothing is not saved (no empty profile is cached) and gets no bar.
 * - Nothing here ever throws: a failing extractor or saver leaves the listing with the profile built from its skills.
 */
export async function resolveListingProfiles(listings: readonly Listing[], cached: CachedProfiles, deps: ProfileDeps = {}): Promise<Map<string, JobProfile>> {
  const out = new Map<string, JobProfile>();
  const misses: { listing: Listing; level: JobLevel; base: Requirement[] }[] = [];
  for (const l of listings) {
    const saved = cached.profiles.get(l.id);
    if (saved && saved.requirements.length > 0 && isCachedFresh(saved, l)) {
      out.set(l.id, saved);
      continue;
    }
    const level = listingLevel(l.kind);
    const base = skillsToRequirements(l.skills, level);
    misses.push({ listing: l, level, base });
    out.set(l.id, { id: listingUrlKey(l.id), ...listingToJobProfile(l, base) }); // in memory; replaced below when it is saved
  }
  if (!cached.ready || !deps.save || misses.length === 0) return out;

  const save = async (l: Listing, requirements: Requirement[]): Promise<void> => {
    const profile = listingToJobProfile(l, requirements);
    let saved: JobProfile | null = null;
    try {
      saved = await deps.save!(profile);
    } catch {
      saved = null;
    }
    out.set(l.id, saved ?? { id: listingUrlKey(l.id), ...profile });
  };

  let saves = Math.max(0, deps.maxSaves ?? MAX_SAVES_PER_VIEW);
  const own = misses.filter((m) => m.base.length > 0).slice(0, saves);
  saves -= own.length;
  await Promise.all(own.map((m) => save(m.listing, m.base)));

  if (!deps.extract) return out;
  const queue = misses.filter((m) => m.base.length === 0);
  let budget = Math.max(0, deps.maxNew ?? MAX_NEW_PROFILES_PER_VIEW);
  let blocked = false;
  while (queue.length > 0 && budget > 0 && saves > 0 && !blocked) {
    // at most `budget` listings per wave, and each uses at most one model call, so the budget can never be overspent
    const wave = queue.splice(0, Math.min(budget, saves));
    const results = await Promise.all(
      wave.map(async (m) => {
        const l = m.listing;
        let result: Extraction | null = null;
        try {
          const description = l.description.trim().slice(0, 3000) || null;
          result = await deps.extract!({ title: cleanText(l.title, 120), description, level: m.level });
        } catch {
          result = null;
        }
        // an extractor that throws may or may not have asked the model: count it, so a broken one cannot loop
        if (!result) return { usedModel: true, blocked: false, saved: false };
        const requirements = sanitizeRequirements(result.requirements, m.level);
        if (requirements.length > 0) await save(l, requirements);
        return { usedModel: result.usedModel, blocked: result.blocked, saved: requirements.length > 0 };
      }),
    );
    for (const r of results) {
      if (r.usedModel) budget -= 1;
      if (r.saved) saves -= 1;
      if (r.blocked) blocked = true;
    }
  }
  return out;
}

// ---------------------------------------------------------------- the model being silent (pure)

/**
 * If the model was asked about a whole view's budget of listings (3) and found nothing for ALL of them, it is probably down (or
 * the shared hourly quota is nearly gone): the view then writes `{ at }` to the per-user `ai_cache`, and for this long
 * the model is not asked again, so a reload never spends the quota while it is failing. (Each single listing that came
 * back empty is remembered separately for 6 hours, like every other saved AI answer: see positions-section.tsx.)
 */
export const MODEL_QUIET_MS = 30 * 60 * 1000;
/**
 * How many questions to the model in ONE view, all answered with nothing, count as "the model is down" (one or two
 * stuck listings alone do not: they are just remembered individually). 3 is a whole view's budget wasted.
 */
export const MODEL_QUIET_AFTER = MAX_NEW_PROFILES_PER_VIEW;

/** Was the model silent recently enough (a saved `{ at }`) that it should not be asked yet? Tolerant of any saved value. */
export function isModelQuiet(raw: unknown, now = Date.now()): boolean {
  const at = raw && typeof raw === "object" ? (raw as { at?: unknown }).at : null;
  return typeof at === "number" && Number.isFinite(at) && at <= now + 60_000 && now - at < MODEL_QUIET_MS;
}

// ---------------------------------------------------------------- ranking (pure)

export type PositionItem = { listing: Listing; profile: JobProfile; percent: number; compat: Compat; applyNow: boolean };
export type PositionRows = { applyNow: PositionItem[]; recommended: PositionItem[] };

/**
 * Scores every listing that has requirements, best first (ties: newest first). A listing without requirements
 * gets no row at all (no bar instead of 0%). Listings in `excludeIds` (already applied to) are skipped.
 */
export function scorePositions(input: {
  listings: readonly Listing[];
  profiles: ReadonlyMap<string, JobProfile>;
  levels: ReadonlyMap<SkillKey, number>;
  chapters: readonly ChapterProgress[];
  excludeIds?: ReadonlySet<string>;
}): PositionItem[] {
  const items: PositionItem[] = [];
  for (const listing of input.listings) {
    if (input.excludeIds?.has(listing.id)) continue;
    const profile = input.profiles.get(listing.id);
    if (!profile || !hasRequirements(profile)) continue;
    const compat = compatibility(input.levels as Map<SkillKey, number>, profile);
    items.push({
      listing,
      profile,
      percent: compat.percent,
      compat,
      applyNow: canApplyNow({ level: profile.level, percent: compat.percent, hasRequirements: true, chapters: input.chapters }),
    });
  }
  return items.sort((a, b) => b.percent - a.percent || b.listing.created_at.localeCompare(a.listing.created_at) || a.listing.id.localeCompare(b.listing.id));
}

/**
 * The two rows. With no evidence at all every listing scores 0, which says nothing, so both rows are empty.
 * The "apply now" row comes first; what it shows is not repeated under "recommended" (apply-now listings that
 * did not fit its limit are still recommended). `total` caps both rows together, apply-now first (the slim row on /internships).
 */
export function buildPositionRows(items: readonly PositionItem[], limits: { applyNow: number; recommended: number; total?: number }, hasEvidence: boolean): PositionRows {
  if (!hasEvidence) return { applyNow: [], recommended: [] };
  const total = limits.total ?? Number.POSITIVE_INFINITY;
  const applyNow = items.filter((i) => i.applyNow).slice(0, Math.min(limits.applyNow, total));
  const shown = new Set(applyNow.map((i) => i.listing.id));
  const recommended = items
    .filter((i) => !shown.has(i.listing.id) && i.percent >= RECOMMEND_MIN_PERCENT)
    .slice(0, Math.max(0, Math.min(limits.recommended, total - applyNow.length)));
  return { applyNow, recommended };
}

/** The skills the best-matching positions ask for and the person lacks, most missing first (used to suggest certificates). */
export function topGaps(items: readonly PositionItem[], fromItems = 5, max = 12): { skill: SkillKey; label: string; weight: number }[] {
  const total = new Map<SkillKey, { label: string; weight: number }>();
  for (const item of items.slice(0, fromItems)) {
    for (const g of item.compat.gaps) {
      if (typeof g.skill !== "string") continue;
      const prev = total.get(g.skill);
      const gain = g.weight * Math.max(1, g.need - g.have);
      total.set(g.skill, { label: prev?.label ?? g.label, weight: (prev?.weight ?? 0) + gain });
    }
  }
  return [...total.entries()]
    .map(([skill, v]) => ({ skill, label: v.label, weight: v.weight }))
    .sort((a, b) => b.weight - a.weight || String(a.skill).localeCompare(String(b.skill)))
    .slice(0, max);
}

/** Everything the two sections need, in one place: listings, the user's chapters and a profile for each listing. */
export async function loadPositionItems(args: {
  supabase: SupabaseClient;
  userId: string;
  levels: ReadonlyMap<SkillKey, number>;
  deps?: ProfileDeps;
}): Promise<{ items: PositionItem[]; chapters: ChapterProgress[] }> {
  const [listings, applied, chapters] = await Promise.all([
    loadLiveListings(args.supabase),
    loadAppliedListingIds(args.supabase, args.userId),
    loadChapterProgress(args.supabase, args.userId),
  ]);
  if (listings.length === 0) return { items: [], chapters };
  const cached = await loadCachedProfiles(args.supabase, listings);
  const profiles = await resolveListingProfiles(listings, cached, args.deps);
  return { items: scorePositions({ listings, profiles, levels: args.levels, chapters, excludeIds: applied }), chapters };
}

/** Only the signed-in user themselves, and never an employer, sees personal recommendations. */
export function mayShowFor(args: { userId: string; authUserId: string | null | undefined; role: string | null | undefined }): boolean {
  return Boolean(args.authUserId) && args.authUserId === args.userId && Boolean(args.role) && args.role !== "employer";
}
