/**
 * The one mapper behind all five `JobSource.toExternalJob` functions (PARALLEL_PLAN.md DEN-6). Each site file only
 * says which field names its actor uses (`fieldSpec`), so every site gets the same safety rules:
 *
 * - An ad needs a non-empty title and a link that is https AND on the site's own host (`source.matches`). An item
 *   whose link points anywhere else is dropped, so scraped data can never produce a link to a third-party site.
 *   The first link field that has a value is the one that counts: there is no falling back to a second field.
 *   A site that only accepts ONE kind of page as an ad (LinkedIn: /jobs/view/<id>/) says so with `canonicalUrl`, and a
 *   link of any other kind on that site (a profile, a company page, a feed) drops the item as well.
 * - Only the fields named in the spec are read, one by one. The item is never spread, copied or iterated, so a
 *   field nobody asked for (LinkedIn's `poster*` recruiter fields, `companyUrl`, `applyUrl`, ...) cannot leak into
 *   the result.
 * - Nothing here throws: unusable input gives null (see `buildExternalJob`).
 *
 * FIELD NAMES ARE NOT CONFIRMED BY A REAL RUN. They come from the actors' public pages (read on 2026-11-28) and
 * from PARALLEL_PLAN.md DEN-6; the documented names are tried first, then plausible alternatives, and anything
 * unknown counts as empty. The Day 0 run with a real actor must confirm them (see the fixtures' `_comment`).
 */
import type { ExternalJob } from "@/lib/contracts";
import { hasClosedNotice, readJobDeadline, saysRemote } from "@/lib/jobs/activity";
import type { JobSource } from "@/lib/jobs/source";
import {
  MAX_DESCRIPTION_LENGTH,
  MAX_TITLE_LENGTH,
  canonicalUrl,
  capText,
  checkedSiteUrl,
  cleanDescription,
  cleanLine,
  cleanTechStack,
  isRecord,
  parseIsoDate,
  parseMoney,
  readKey,
  salaryText,
  stableIdFromUrl,
} from "@/lib/jobs/map-helpers";

const LIST_KEYS = [
  "id",
  "title",
  "company",
  "city",
  "url",
  "postedAt",
  "description",
  "techStack",
  "salaryText",
  "salaryMin",
  "salaryMax",
  "salaryCurrency",
  "salaryPeriod",
] as const;
export type ListKey = (typeof LIST_KEYS)[number];

export type FieldSpec = Record<ListKey, readonly string[]> & {
  /** LinkedIn writes "City, Region, Country": keep the first part as the city. */
  cityFirstPart?: boolean;
  workMode?: readonly string[];
  relativeDate?: readonly string[];
  /** Text appended after the description (jobs.bg `requirements`), unless the description already has it. */
  descriptionExtra?: readonly string[];
  /**
   * Fields that read ONLY the site's own names and never the common alternatives. Used where a common name means
   * something else on that site (jobtiger.bg: `location` is a region such as "Other Bulgarian", never the city).
   */
  exact?: readonly ListKey[];
  /**
   * Site-specific canonical form of an already verified link (LinkedIn: /jobs/view/<id>/). When it gives null the
   * link is not ONE ad of that site (a profile, a company page, a feed, a search) and the item is DROPPED: it is
   * never shown with the generic canonical form instead.
   */
  canonicalUrl?: (url: URL) => string | null;
  /** The ad's id from its link, for an item with no id of its own (LinkedIn: the number at the end). */
  idFromUrl?: (url: URL) => string | null;
};

/**
 * Plausible names shared by all sites, tried AFTER a site's own documented names. `applyUrl` is deliberately not
 * here: it often points to the employer's own site. Nothing here is a recruiter or hiring-person field.
 */
const COMMON: Record<ListKey, readonly string[]> = {
  id: ["id", "jobId", "sourceId", "job_id"],
  title: ["title", "jobTitle", "job_title", "positionTitle", "position"],
  company: ["company", "companyName", "employer"],
  city: ["city", "location", "locations"],
  url: ["url", "jobUrl", "link"],
  postedAt: ["datePosted", "postedAt", "postedDate", "publishDate", "publishedAt", "date"],
  description: ["description", "descriptionMarkdown", "jobDescription", "details", "excerpt"],
  techStack: ["techStack", "technologies", "skills"],
  salaryText: ["salary", "salaryText", "salaryRange"],
  salaryMin: ["salaryMin", "minSalary"],
  salaryMax: ["salaryMax", "maxSalary"],
  salaryCurrency: ["salaryCurrency", "currency"],
  salaryPeriod: ["salaryPeriod", "period"],
};

/**
 * A site's own documented field names first, then the common alternatives (without repeats), except for the keys the
 * site lists under `exact`, which keep only its own names.
 */
export function fieldSpec(own: Partial<FieldSpec>): FieldSpec {
  const spec = { ...own } as FieldSpec;
  for (const key of LIST_KEYS) {
    const mine = own[key] ?? [];
    spec[key] = own.exact?.includes(key) ? Array.from(new Set(mine)) : Array.from(new Set([...mine, ...COMMON[key]]));
  }
  return spec;
}

// ---------------------------------------------------------------- reading one field

function firstValue(item: unknown, keys: readonly string[], usable: (v: unknown) => boolean): unknown {
  for (const key of keys) {
    const value = readKey(item, key);
    if (usable(value)) return value;
  }
  return undefined;
}

function firstLine(item: unknown, keys: readonly string[], max: number): string | null {
  for (const key of keys) {
    const text = cleanLine(readKey(item, key), max);
    if (text) return text;
  }
  return null;
}

/** The first field that holds a non-empty string, as it is. Used for links: that one decides, no second chance. */
function firstNonEmptyString(item: unknown, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = readKey(item, key);
    if (typeof value === "string" && value.trim() !== "") return value;
  }
  return null;
}

/** The ad's own id: a non-empty string or a finite number. Never an object (it would print as "[object Object]"). */
function ownId(item: unknown, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = readKey(item, key);
    const text = typeof value === "number" && Number.isFinite(value) ? String(value) : cleanLine(value, 150);
    if (text) return text;
  }
  return null;
}

/** A company is a string or `{ name }`. */
function companyName(item: unknown, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = readKey(item, key);
    const text = cleanLine(typeof value === "object" ? readKey(value, "name") : value, 200);
    if (text) return text;
  }
  return null;
}

/** A city is a string, a list (the first entry counts) or `{ name }`. */
function cityName(item: unknown, keys: readonly string[], firstPart: boolean): string | null {
  for (const key of keys) {
    let value = readKey(item, key);
    if (Array.isArray(value)) value = value.slice(0, 20).find((v) => typeof v === "string" && v.trim() !== "");
    else if (typeof value === "object") value = readKey(value, "name") ?? readKey(value, "city");
    const text = cleanLine(value, 200);
    if (!text) continue;
    const city = firstPart ? (text.split(",")[0]?.trim() ?? text) : text;
    const out = cleanLine(city, 120);
    if (out) return out;
  }
  return null;
}

function description(item: unknown, spec: FieldSpec): string | null {
  let base: string | null = null;
  for (const key of spec.description) {
    base = cleanDescription(readKey(item, key));
    if (base) break;
  }
  let extra: string | null = null;
  for (const key of spec.descriptionExtra ?? []) {
    extra = cleanDescription(readKey(item, key));
    if (extra) break;
  }
  if (extra && base && base.includes(extra)) extra = null;
  const joined = [base, extra].filter((x): x is string => Boolean(x)).join("\n\n");
  const out = capText(joined, MAX_DESCRIPTION_LENGTH).trim();
  return out === "" ? null : out;
}

function salary(item: unknown, spec: FieldSpec): string | null {
  // `salary` is one string on jobs.bg and LinkedIn, but tolerate an object { min, max, currency, period }.
  const obj = firstValue(item, spec.salaryText, isRecord);
  const text = firstValue(item, spec.salaryText, (v) => cleanLine(v, 100) !== null);
  const min = firstValue(item, spec.salaryMin, (v) => parseMoney(v) !== null) ?? readKey(obj, "min");
  const max = firstValue(item, spec.salaryMax, (v) => parseMoney(v) !== null) ?? readKey(obj, "max");
  const currency = firstValue(item, spec.salaryCurrency, (v) => cleanLine(v, 8) !== null) ?? readKey(obj, "currency");
  const period = firstValue(item, spec.salaryPeriod, (v) => cleanLine(v, 30) !== null) ?? readKey(obj, "period");
  return salaryText({ text: text ?? readKey(obj, "text"), min, max, currency, period });
}

// ---------------------------------------------------------------- the mapper

type SiteIdentity = Pick<JobSource, "id" | "matches">;

/**
 * One dataset item -> ExternalJob, or null when it is unusable (not an object, no title, no link, or a link that is
 * not https on the site's own host). Never throws: any error while reading the item, including a getter or a proxy
 * that throws, gives null.
 */
export function buildExternalJob(source: SiteIdentity, item: unknown, spec: FieldSpec, fetchedAt?: Date): ExternalJob | null {
  try {
    return build(source, item, spec, fetchedAt);
  } catch {
    return null;
  }
}

function relativePostedDate(value: unknown, fetchedAt: Date): string | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{1,3})\s+(minute|hour|day|week|month|year)s?\s+ago$/i.exec(value.trim());
  if (!match) return null;
  const minutes = { minute: 1, hour: 60, day: 1440, week: 10080, month: 43200, year: 525600 };
  const unit = match[2].toLowerCase() as keyof typeof minutes;
  return new Date(fetchedAt.getTime() - Number(match[1]) * minutes[unit] * 60_000).toISOString();
}

function build(source: SiteIdentity, item: unknown, spec: FieldSpec, fetchedAt?: Date): ExternalJob | null {
  if (!isRecord(item)) return null;

  const title = firstLine(item, spec.title, MAX_TITLE_LENGTH);
  if (!title) return null;

  const rawUrl = firstNonEmptyString(item, spec.url);
  const parsed = checkedSiteUrl(rawUrl, source.matches);
  if (!parsed) return null;
  // A site-specific canonical form decides alone: when it says null this link is not one ad of the site, so the item
  // is dropped (no falling back to the generic form, which would keep profile and company pages as "ads").
  const canonical = spec.canonicalUrl ? spec.canonicalUrl(parsed) : canonicalUrl(parsed);
  if (!canonical) return null;
  // Checked again on the final text: whatever a site-specific canonical form produced must still be on the site.
  const finalUrl = checkedSiteUrl(canonical, source.matches);
  if (!finalUrl) return null;
  const url = finalUrl.href;

  const sourceJobId = ownId(item, spec.id) ?? spec.idFromUrl?.(finalUrl) ?? stableIdFromUrl(finalUrl);

  let postedAt: string | null = null;
  for (const key of spec.postedAt) {
    postedAt = parseIsoDate(readKey(item, key));
    if (postedAt) break;
  }

  if (!postedAt && fetchedAt) {
    for (const key of spec.relativeDate ?? []) {
      postedAt = relativePostedDate(readKey(item, key), fetchedAt);
      if (postedAt) break;
    }
  }

  let techStack: string[] = [];
  for (const key of spec.techStack) {
    techStack = cleanTechStack(readKey(item, key));
    if (techStack.length > 0) break;
  }

  const city = cityName(item, spec.city, spec.cityFirstPart === true);
  const details = description(item, spec);
  const statusKeys = ["status", "jobStatus", "changeStatus", "applicationStatus"] as const;
  const closed = statusKeys.some(key => {
    const status = cleanLine(readKey(item, key), 80)?.toLowerCase().replace(/[\s-]+/g, "_") ?? "";
    return /^(?:closed|expired|inactive|removed|deleted|archived|unpublished|deactivated|filled|not_accepting_applications|no_longer_accepting_applications)$/.test(status)
      || hasClosedNotice(status.replace(/_/g, " "));
  }) || ["isExpired", "expired", "isClosed", "closed", "isArchived", "isRemoved"].some(key => readKey(item, key) === true)
    || ["isActive", "isOpen", "acceptingApplications", "isAcceptingApplications"].some(key => readKey(item, key) === false)
    || hasClosedNotice(details) || hasClosedNotice(title);
  const validThrough = ["validThrough", "applicationDeadline", "expiresAt", "expirationDate", "closingDate"]
    .map(key => readJobDeadline(readKey(item, key))).find(Boolean);
  const remote = [...(spec.workMode ?? []), ...spec.city].some(key => {
    const value = readKey(item, key);
    return Array.isArray(value) ? value.slice(0, 20).some(entry => saysRemote(cleanLine(entry, 120)))
      : saysRemote(cleanLine(value, 120));
  }) || saysRemote(city) || readKey(item, "remote") === true || readKey(item, "isRemote") === true;

  return {
    source: source.id,
    sourceJobId,
    url,
    title,
    company: companyName(item, spec.company),
    city,
    salaryText: salary(item, spec),
    postedAt,
    description: details,
    ...(closed && { closed }),
    ...(validThrough && { validThrough }),
    ...(remote && { remote }),
    techStack,
  };
}

/**
 * A whole dataset (the array `getItems` returns) -> the usable ads, in order, one per link. Anything that is not an
 * array gives []. At most 200 items are looked at.
 */
export function mapDataset(source: Pick<JobSource, "toExternalJob">, items: unknown): ExternalJob[] {
  const out: ExternalJob[] = [];
  try {
    if (!Array.isArray(items)) return [];
    const seen = new Set<string>();
    for (const item of items.slice(0, 200)) {
      const job = source.toExternalJob(item);
      if (!job || seen.has(job.url)) continue;
      seen.add(job.url);
      out.push(job);
    }
  } catch {
    // a broken dataset keeps what was mapped so far
  }
  return out;
}
