/**
 * Small, pure cleaners for scraped or model-written text. Everything that comes from an actor or a PDF goes
 * through these before it is stored: control and invisible characters removed, lengths capped, dates normalised
 * to "YYYY" or "YYYY-MM", links kept only when they are plain https. Never throws.
 */

export type Rec = Record<string, unknown>;

export function isRecord(value: unknown): value is Rec {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Invisible characters that can hide text or flip its direction (zero-width, bidi overrides, soft hyphen, BOM). */
const INVISIBLE = /[­​-‏‪-‮⁠-⁤⁦-⁩﻿]/g;

/**
 * A lone surrogate (half of an emoji) is not valid text: Postgres jsonb refuses it (22P05) and JSON.stringify escapes it
 * as a lone \ud83d. With the `u` flag a surrogate PAIR is one code point, so this matches only the broken halves.
 * Cutting a string with slice() can leave one at the end, and scraped text can contain one anywhere.
 */
const LONE_SURROGATE = /[\ud800-\udfff]/gu;
export const wellFormed = (s: string): string => s.replace(LONE_SURROGATE, "");

/** Control characters except newline and tab, NUL included: Postgres text and jsonb cannot hold the NUL character (\u0000). */
const CONTROL_EXCEPT_NL_TAB = /(?![\n\t])\p{Cc}/gu;

/** The text of a value: a string or number as is, or the first text-like field of a small object. Otherwise "". */
function textOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (isRecord(value)) {
    for (const key of ["text", "value", "name", "label", "title", "localized", "default"]) {
      const inner = value[key];
      if (typeof inner === "string") return inner;
    }
  }
  return "";
}

/**
 * Trimmed text, at most `max` characters, without control or invisible characters. Newlines are kept (at most one
 * blank line in a row) only when `multiline` is set; otherwise everything becomes one line.
 */
export function cleanText(value: unknown, max: number, multiline = false): string {
  const raw = wellFormed(textOf(value).slice(0, max * 3 + 100)); // cheap cut first: a scraped field can be megabytes
  if (!raw) return "";
  let s = raw
    .replace(/\r\n?/g, "\n")
    .replace(INVISIBLE, "")
    .replace(/\p{Cc}/gu, (ch) => (ch === "\n" ? "\n" : " "));
  s = multiline ? s.replace(/[^\S\n]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n") : s.replace(/\s+/g, " ");
  s = s.trim();
  if (s.length > max) s = wellFormed(s.slice(0, max)).trimEnd(); // never end on half a surrogate pair
  return s;
}

/** A non-negative whole number: 12, "12", "1,204 endorsements" or a list (its length). Anything else is 0. */
export function toCount(value: unknown, max = 100_000): number {
  let n = 0;
  if (typeof value === "number" && Number.isFinite(value)) n = value;
  else if (typeof value === "string") {
    const m = /^\s*(\d[\d,.\s]*)/.exec(value);
    if (m) n = Number(m[1].replace(/[^\d]/g, ""));
  } else if (Array.isArray(value)) n = value.length; // a list of people who endorsed: only the count is kept, never the names
  else if (isRecord(value)) return toCount(value.count ?? value.total ?? value.value, max);
  return Number.isFinite(n) ? Math.max(0, Math.min(max, Math.round(n))) : 0;
}

/** A link kept only when it is a plain https address without credentials, at most 500 characters. */
export function httpsUrlOrNull(value: unknown): string | null {
  const text = cleanText(value, 600);
  if (!text) return null;
  try {
    const u = new URL(text);
    if (u.protocol !== "https:" || u.username || u.password) return null;
    return u.href.length <= 500 ? u.href : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- dates

const MONTHS_EN = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTHS_BG = ["януари", "февруари", "март", "април", "май", "юни", "юли", "август", "септември", "октомври", "ноември", "декември"];
/** "Present", "current" and their Bulgarian forms mean "still going": that is a null end date. */
const PRESENT = /^(present|current|currently|now|ongoing|today|to date|till date|до момента|до днес|в момента|настояще|сега)$/iu;

const pad = (n: number) => String(n).padStart(2, "0");
const validYear = (n: number) => Number.isInteger(n) && n >= 1900 && n <= 2100;

/** 1-12 from a number, a numeric string, or an English/Bulgarian month name (full or three letters). Else null. */
function monthFrom(value: unknown): number | null {
  if (typeof value === "number") return Number.isInteger(value) && value >= 1 && value <= 12 ? value : null;
  if (typeof value !== "string") return null;
  const s = value.trim().toLowerCase().replace(/\.$/, "");
  if (/^\d{1,2}$/.test(s)) {
    const n = Number(s);
    return n >= 1 && n <= 12 ? n : null;
  }
  if (s === "sept") return 9;
  for (const names of [MONTHS_EN, MONTHS_BG]) {
    const i = names.findIndex((m) => s === m || s === m.slice(0, 3));
    if (i >= 0) return i + 1;
  }
  return null;
}

const yearMonth = (year: number, month: number | null) => (validYear(year) ? (month ? `${year}-${pad(month)}` : `${year}`) : null);

function dateFromString(raw: string): string | null {
  const s = raw.trim();
  if (!s || PRESENT.test(s)) return null;
  let m: RegExpExecArray | null;
  if ((m = /^(\d{4})-(\d{1,2})(?:-\d{1,2})?(?:[T ].*)?$/.exec(s))) return yearMonth(Number(m[1]), monthFrom(m[2]));
  if ((m = /^(\d{1,2})[./-](\d{4})$/.exec(s))) return yearMonth(Number(m[2]), monthFrom(m[1]));
  if ((m = /^\d{1,2}[./-]\d{1,2}[./-](\d{4})$/.exec(s))) return yearMonth(Number(m[1]), null); // 03/04/2021: day and month order is unknown, keep the year
  if ((m = /^(?:\d{1,2}\s+)?(\p{L}{3,12})\.?,?\s+(\d{4})$/u.exec(s))) {
    const month = monthFrom(m[1]);
    return month ? yearMonth(Number(m[2]), month) : null;
  }
  if ((m = /^(\d{4})$/.exec(s))) return yearMonth(Number(m[1]), null);
  return null;
}

/**
 * "2021-03", "2021", "Mar 2021", "March 2021", "03/2021", {year: 2021, month: 3}, {year: 2021, month: "Mar"},
 * a year as a number or an epoch in milliseconds. Present/current and anything unreadable give null.
 */
export function normaliseDate(value: unknown): string | null {
  if (typeof value === "number") {
    if (validYear(value)) return `${value}`;
    if (value > 1e11 && value < 5e12) {
      const d = new Date(value);
      return yearMonth(d.getUTCFullYear(), d.getUTCMonth() + 1);
    }
    return null;
  }
  if (typeof value === "string") return dateFromString(value.slice(0, 80));
  if (isRecord(value)) {
    const lookup = (k: string) => Object.entries(value).find(([key]) => key.toLowerCase() === k)?.[1];
    const yearRaw = lookup("year");
    const year = typeof yearRaw === "number" ? yearRaw : typeof yearRaw === "string" && /^\d{4}$/.test(yearRaw.trim()) ? Number(yearRaw) : NaN;
    if (validYear(year)) return yearMonth(year, monthFrom(lookup("month")));
    for (const k of ["date", "text", "value"]) {
      const inner = lookup(k);
      if (typeof inner === "string") return dateFromString(inner.slice(0, 80));
    }
  }
  return null;
}

/** "Jan 2020 - Present", "2018 to 2020 · 2 yrs": the two ends. A single date counts as the start. */
export function rangeFromText(text: string): { from: string | null; to: string | null } {
  const head = text.slice(0, 120).split("·")[0].split("(")[0];
  const parts = head.split(/\s+(?:-|–|—|to|до)\s+/iu);
  if (parts.length >= 2) return { from: dateFromString(parts[0]), to: dateFromString(parts[1]) };
  return { from: dateFromString(parts[0] ?? ""), to: null };
}

// ---------------------------------------------------------------- aliases

/** "Full Name", "full_name" and "fullName" are the same key. */
export function normKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Keys that never get copied into stored raw data: contact details, other people's texts, recruiter fields. */
const SENSITIVE_KEY = /email|phone|mobile|birth|contactinfo|poster|recruiter|recommendation|peoplealso|similarprofile/;

/**
 * A bounded copy of the actor's output for the `raw` column. Contact details (email, phone, birthday), recruiter
 * ("poster*") fields and other people's recommendations are dropped; depth, list sizes, text length and the total
 * size are capped, so a hostile or huge answer cannot bloat the table. Never throws.
 */
export function sanitizeRaw(value: unknown): unknown {
  const MAX_TOTAL = 300_000;
  // Postgres jsonb refuses NUL and lone surrogates: an insert that fails here would waste the paid scrape.
  const scrub = (s: string, max: number) => wellFormed(s.replace(INVISIBLE, "").replace(CONTROL_EXCEPT_NL_TAB, "").slice(0, max));
  const copy = (v: unknown, depth: number): unknown => {
    if (typeof v === "string") return scrub(v, 6000);
    if (typeof v === "number") return Number.isFinite(v) ? v : null;
    if (typeof v === "boolean" || v === null) return v;
    if (depth >= 8) return null;
    if (Array.isArray(v)) return v.slice(0, 200).map((x) => copy(x, depth + 1));
    if (isRecord(v)) {
      const out: Rec = {};
      for (const [k, x] of Object.entries(v).slice(0, 120)) {
        if (k === "__proto__" || SENSITIVE_KEY.test(normKey(k))) continue;
        out[scrub(k, 80)] = copy(x, depth + 1);
      }
      return out;
    }
    return null;
  };
  try {
    const out = copy(value, 0);
    return JSON.stringify(out).length > MAX_TOTAL ? { truncated: true } : out;
  } catch {
    return { truncated: true };
  }
}
