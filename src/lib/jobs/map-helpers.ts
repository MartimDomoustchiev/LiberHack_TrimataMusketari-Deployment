/**
 * Pure helpers shared by the five job-site mappers (PARALLEL_PLAN.md DEN-6). No server-only code, no Next.js,
 * no network: everything here takes unknown input and never throws, so tests and the mappers can import it freely.
 *
 * What the mappers read comes from scraped pages, so it is data and never instructions: every string is
 * cleaned (control and invisible characters, lone surrogates, HTML) and capped before it is stored or shown.
 */

// ------------------------------------------------------------------ limits

export const MAX_KEYWORD_LENGTH = 80;
export const MIN_RESULTS = 1;
export const MAX_RESULTS = 50;
/** What a search asks every site for when the caller gives no usable number (PARALLEL_PLAN.md DEN-7: 20 each). */
export const DEFAULT_RESULTS = 20;
export const MAX_TITLE_LENGTH = 200;
export const MAX_DESCRIPTION_LENGTH = 8000;
export const MAX_URL_LENGTH = 2048;
const MAX_TECH_ITEMS = 50;
const MAX_TECH_ITEM_LENGTH = 60;
/** Strings are cut to this size BEFORE any regex runs, so a huge scraped field can never be slow to clean. */
const RAW_TEXT_CAP = 64_000;

// ------------------------------------------------------------------ text

/**
 * Every character that shows nothing, whatever its code point: the Unicode "format" characters (zero-width, bidi
 * marks and overrides, soft hyphen, Arabic marks, the language TAG characters U+E0000-E007F that can smuggle hidden
 * text into a description, ...) and the "default ignorable" ones (combining grapheme joiner U+034F, Hangul fillers
 * such as U+3164, variation selectors, U+180E). They are a classic way to fake a title or to hide an instruction in
 * text that later goes to a model. Matched by Unicode property, not by a hand-written list, so none is forgotten.
 */
const INVISIBLE = /[\p{Cf}\p{Default_Ignorable_Code_Point}\p{Zl}\p{Zp}]/gu;

/**
 * Drops control characters (including NUL, which Postgres text refuses), invisible characters (see INVISIBLE) and
 * lone surrogates (which break JSON and Postgres). Line breaks become "\n" when `keepNewlines`, otherwise a space.
 */
function stripChars(input: string, keepNewlines: boolean): string {
  const newline = keepNewlines ? "\n" : " ";
  const n = input.length;
  let out = "";
  for (let i = 0; i < n; i++) {
    const c = input.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = i + 1 < n ? input.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += input[i] + input[i + 1]; // a valid pair: kept here, INVISIBLE below drops it if it is a hidden character
        i++;
      }
      continue; // a lone high surrogate is dropped
    }
    if (c >= 0xdc00 && c <= 0xdfff) continue; // a lone low surrogate
    if (c === 13) {
      if (input.charCodeAt(i + 1) === 10) continue; // CRLF counts once
      out += newline;
      continue;
    }
    if (c === 10 || c === 11 || c === 12 || c === 0x85 || c === 0x2028 || c === 0x2029) {
      out += newline;
      continue;
    }
    if (c === 9) {
      out += " ";
      continue;
    }
    if (c < 32 || (c >= 127 && c <= 159)) continue;
    out += input[i];
  }
  return out.replace(INVISIBLE, "");
}

/** At most `max` UTF-16 units, never ending in half of a surrogate pair. */
export function capText(s: string, max: number): string {
  if (s.length <= max) return s;
  let cut = s.slice(0, max);
  const last = cut.charCodeAt(cut.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) cut = cut.slice(0, -1);
  return cut;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  bull: "•",
  laquo: "«",
  raquo: "»",
};

/** The few HTML entities scraped text really contains. One pass only: "&amp;lt;" becomes "&lt;", not "<". */
export function decodeEntities(s: string): string {
  if (!s.includes("&")) return s;
  return s.replace(/&(#[xX][0-9a-fA-F]{1,6}|#[0-9]{1,7}|[a-zA-Z]{2,8});/g, (match, body: string) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return "";
      try {
        return String.fromCodePoint(code);
      } catch {
        return "";
      }
    }
    return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, body) ? NAMED_ENTITIES[body] : match;
  });
}

/**
 * One line of text (a title, a company, a city): entities decoded, control and invisible characters removed,
 * whitespace collapsed, capped. Non-strings give null, and so does a string that is empty after cleaning.
 */
export function cleanLine(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const decoded = decodeEntities(value.slice(0, max * 4 + 64));
  const line = stripChars(decoded, false).replace(/\s+/g, " ").trim();
  const out = capText(line, max).trim();
  return out === "" ? null : out;
}

/**
 * Only REAL HTML markup is treated as markup. Anything else that merely looks like a tag is text and stays: a dev.bg
 * ad says "List<String>", "Map<K,V>", "vector<int>" or "Observable<Form>" and those must reach the requirement
 * extraction as they are. So a tag counts when
 * - its name is on this list (the usual elements of an ad or of a page pasted from a browser or from Word) AND it is
 *   written in lower case ("<div>") or, for names of two letters or more, in capitals ("<DIV>", old-style HTML). A
 *   capitalised name ("<Form>", "<Button>", "<Option>") is a type or a component, never markup, and a single capital
 *   letter ("<A>", "<P>") is a type parameter; or
 * - it has a namespace prefix, as Word's "<o:p>" and "<w:sdt>" do.
 * Names that are common type or header names ("map", "template", "list", "string") are deliberately NOT on the list.
 */
const HTML_TAG_NAMES = [
  "a", "abbr", "address", "area", "article", "aside", "audio", "b", "base", "bdo", "big", "blockquote", "body", "br",
  "button", "canvas", "caption", "center", "cite", "code", "col", "colgroup", "dd", "del", "details", "dfn", "dir",
  "div", "dl", "dt", "em", "embed", "fieldset", "figcaption", "figure", "font", "footer", "form", "frame", "frameset",
  "h[1-6]", "head", "header", "hr", "html", "i", "iframe", "img", "input", "ins", "kbd", "label", "legend", "li",
  "link", "main", "mark", "menu", "meta", "nav", "nobr", "noscript", "object", "ol", "option", "p", "param", "path",
  "picture", "pre", "q", "s", "samp", "script", "section", "select", "small", "source", "span", "strike", "strong",
  "style", "sub", "summary", "sup", "svg", "table", "tbody", "td", "textarea", "tfoot", "th", "thead", "title", "tr",
  "track", "tt", "u", "ul", "var", "video", "wbr",
];
const NAME_PATTERN = [
  ...HTML_TAG_NAMES,
  ...HTML_TAG_NAMES.filter((n) => n.length >= 2).map((n) => n.toUpperCase()),
  "[a-zA-Z][a-zA-Z0-9]{0,15}:[a-zA-Z][a-zA-Z0-9]{0,15}",
].join("|");
/** `<name>`, `<name attr="x">`, `<name/>` or `</name>`: after the name comes a space, a slash or the end of the tag. */
const TAG_SOURCE = `<\\/?(?:${NAME_PATTERN})(?=[\\s/>])[^<>]{0,300}>`;
const HTML_HINT = new RegExp(TAG_SOURCE);
const HTML_TAG = new RegExp(TAG_SOURCE, "g");

/**
 * Tags are removed with bounded patterns only (nothing can scan across the whole text), so no input is slow.
 * Script and style blocks are dropped with their content; paragraphs end with a blank line, list items and
 * other blocks with a line break, and an item starts with "- ". Only real HTML tag names count (see HTML_TAG_NAMES).
 */
function htmlToText(s: string): string {
  return s
    .replace(/<(script|style)\b[^<>]{0,300}>[^<]{0,20000}<\/\1\s*>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|h[1-6])\s*>/gi, "\n\n")
    .replace(/<\/(?:div|li|tr|ul|ol|table|section|article)\s*>/gi, "\n")
    .replace(/<li(?:\s[^<>]{0,300})?>/gi, "- ")
    .replace(HTML_TAG, "");
}

/**
 * A job description as plain text: HTML tags removed when the text has any (line breaks and list items kept),
 * entities decoded, control characters removed, blank runs collapsed, capped at `max` (8000) characters.
 * Line breaks ("\n") are kept on purpose: they are the only structure the requirement extraction and the
 * job page have to work with. Arrays of strings (a list of requirements) are joined line by line.
 */
export function cleanDescription(value: unknown, max: number = MAX_DESCRIPTION_LENGTH): string | null {
  let raw: string;
  if (typeof value === "string") raw = value;
  else if (Array.isArray(value)) {
    raw = value
      .slice(0, 200)
      .filter((x): x is string => typeof x === "string")
      .map((x) => x.slice(0, 2000))
      .join("\n");
  } else return null;
  raw = raw.slice(0, RAW_TEXT_CAP);
  const text = HTML_HINT.test(raw) ? htmlToText(raw) : raw;
  const clean = stripChars(decodeEntities(text), true)
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const out = capText(clean, max).trim();
  return out === "" ? null : out;
}

/**
 * Tech names as a deduplicated list (case-insensitive, the first spelling wins). Accepts an array of strings or of
 * `{ name }` objects, or one comma/semicolon/pipe/line separated string. Anything longer than 60 characters is
 * not a technology name and is dropped.
 */
export function cleanTechStack(value: unknown): string[] {
  let list: unknown[];
  if (Array.isArray(value)) list = value.slice(0, 200);
  else if (typeof value === "string") list = value.slice(0, 4000).split(/[,;|\n]/);
  else return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const el of list) {
    const name = cleanLine(typeof el === "object" ? readKey(el, "name") ?? readKey(el, "label") : el, 200);
    if (!name || name.length > MAX_TECH_ITEM_LENGTH) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length >= MAX_TECH_ITEMS) break;
  }
  return out;
}

// ------------------------------------------------------------------ reading unknown items

/** An own property of a plain object, or undefined: never throws (getters and proxies included), never walks the prototype. */
export function readKey(obj: unknown, key: string): unknown {
  try {
    if (typeof obj !== "object" || obj === null || Array.isArray(obj)) return undefined;
    if (!Object.prototype.hasOwnProperty.call(obj, key)) return undefined;
    return (obj as Record<string, unknown>)[key];
  } catch {
    return undefined;
  }
}

/** A plain (non-array) object. A revoked proxy, which throws on every check, counts as no. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  try {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
}

// ------------------------------------------------------------------ search input

/**
 * The keyword sent to an actor: control and invisible characters removed, whitespace collapsed, trimmed, at most
 * 80 characters (counted in characters, so an emoji is never cut in half), trimmed again after the cut.
 */
export function cleanKeyword(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const line = stripChars(raw.slice(0, 1000), false).replace(/\s+/g, " ").trim();
  return Array.from(line).slice(0, MAX_KEYWORD_LENGTH).join("").trim();
}

/**
 * Whether a cleaned keyword is worth a paid actor run: it needs at least one letter or digit.
 *
 * THE CALLER MUST REFUSE a keyword for which this is false (search.ts / the /jobs search action) and must not start
 * a run. The `searchInput` of every source stays total (it never throws) and returns an input with an empty
 * `searchQuery` for such a keyword, but that is NOT safe to send: dev.bg's schema says an empty query returns
 * all listings and jobs.bg falls back to "developer", so a run would cost money and show unrelated ads.
 */
export function isSearchableKeyword(cleaned: string): boolean {
  return /[\p{L}\p{N}]/u.test(cleaned);
}

/**
 * How many ads to ask a site for: a whole number from 1 to 50. 0 is never returned because "0" means "no limit"
 * for these actors. NaN or a non-number falls back to 20; Infinity is capped to 50.
 */
export function clampMaxResults(raw: unknown): number {
  let n: number;
  if (typeof raw === "number") n = raw;
  else if (typeof raw === "string" && raw.trim() !== "") n = Number(raw);
  else return DEFAULT_RESULTS;
  if (Number.isNaN(n)) return DEFAULT_RESULTS;
  return Math.min(MAX_RESULTS, Math.max(MIN_RESULTS, Math.floor(n)));
}

/** The one place keyword and result count are clamped for all five sources. */
export function searchArgs(keyword: unknown, maxResults: unknown): { keyword: string; maxResults: number } {
  return { keyword: cleanKeyword(keyword), maxResults: clampMaxResults(maxResults) };
}

// ------------------------------------------------------------------ urls

/** Query parameters that only track a visit. They are dropped so one ad is one url. All lowercase. */
const TRACKING_PARAMS = new Set([
  "fbclid",
  "gclid",
  "msclkid",
  "trackingid",
  "refid",
  "trk",
  "trkinfo",
  "lipi",
  "midtoken",
  "midsig",
  "ebp",
  "originalsubdomain",
]);

function isTrackingParam(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.startsWith("utm_") || TRACKING_PARAMS.has(lower);
}

/**
 * A strict https link: a string of at most 2048 characters with no whitespace or control characters inside, no
 * user name or password (`https://dev.bg@evil.com` has a different host than it looks), and no explicit port.
 * Returns the parsed URL, or null.
 */
export function parseHttpsUrl(raw: unknown): URL | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  if (s === "" || s.length > MAX_URL_LENGTH) return null;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c <= 32 || (c >= 127 && c <= 159)) return null;
  }
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username !== "" || url.password !== "") return null;
  if (url.port !== "") return null; // the default 443 is dropped by the parser
  if (url.hostname === "") return null;
  return url;
}

/** `domain` itself or a real subdomain of it, never a substring: "evil-dev.bg" and "dev.bg.evil.com" do not match "dev.bg". */
export function hostMatches(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

/** A strict https link (see `parseHttpsUrl`) that also belongs to the site, per that source's `matches`. */
export function checkedSiteUrl(raw: unknown, matches: (url: URL) => boolean): URL | null {
  const url = parseHttpsUrl(raw);
  if (!url) return null;
  try {
    return matches(url) ? url : null;
  } catch {
    return null;
  }
}

/** The link without its fragment and without tracking parameters, so the same ad always has the same url. */
export function canonicalUrl(url: URL): string {
  const copy = new URL(url.href);
  copy.hash = "";
  const drop: string[] = [];
  for (const key of copy.searchParams.keys()) if (isTrackingParam(key)) drop.push(key);
  for (const key of drop) copy.searchParams.delete(key);
  return copy.href;
}

/** 32-bit FNV-1a as 8 hex digits: a short, deterministic fingerprint (not a security feature). */
export function shortHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/**
 * A stable id for an ad that has no id of its own: the path without leading and trailing slashes, plus the
 * remaining (non-tracking) query parameters in sorted order. The same ad gives the same id with or without
 * `?utm_source=...` or `#fragment`. Long paths are cut and given a hash suffix; a link with no path gets a hash.
 */
export function stableIdFromUrl(url: URL): string {
  const copy = new URL(canonicalUrl(url));
  const path = copy.pathname.replace(/^\/+/, "").replace(/\/+$/, "");
  const pairs = Array.from(copy.searchParams.entries())
    .map(([k, v]) => `${k}=${v}`)
    .sort();
  let id = pairs.length > 0 ? `${path}?${pairs.join("&")}` : path;
  if (id === "") return `h${shortHash(copy.href)}`;
  if (id.length > 120) id = `${capText(id, 100)}~${shortHash(id)}`;
  return id;
}

// ------------------------------------------------------------------ dates

/** Plausible posting years. Anything else ("0001-01-01", "9999-12-31") is a bug in the page, not a date. */
const MIN_YEAR = 2000;
const MAX_YEAR = 2100;

function dateFromParts(y: number, mo: number, d: number, h = 0, mi = 0, s = 0, ms = 0, offsetMinutes = 0): string | null {
  if (y < MIN_YEAR || y > MAX_YEAR) return null;
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;
  const t = Date.UTC(y, mo - 1, d, h, mi, s, ms);
  const date = new Date(t);
  // Date.UTC rolls "February 30" over into March: reject anything that does not round-trip.
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  const shifted = new Date(t - offsetMinutes * 60_000);
  if (Number.isNaN(shifted.getTime())) return null;
  const year = shifted.getUTCFullYear();
  if (year < MIN_YEAR || year > MAX_YEAR) return null;
  return shifted.toISOString();
}

const ISO_DATE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?)?\s?(Z|[+-]\d{2}(?::?\d{2})?)?$/i;
const BG_DATE = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/;

/**
 * A posting date as an ISO string, or null. Deliberately strict and not built on `new Date(text)`, whose parser
 * guesses (it reads "02.07.2026" month first, and "1" as a year):
 * - ISO 8601 "2026-07-02" or "2026-07-02T10:30:00Z" (no time zone means UTC),
 * - the Bulgarian "02.07.2026", day first, dots only ("02/07/2026" is ambiguous and refused),
 * - a plain epoch number in seconds (10 digits) or milliseconds (13 digits).
 * Texts such as "2 days ago" are not dates and give null.
 */
export function parseIsoDate(value: unknown): string | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    const ms = value >= 1e9 && value < 1e11 ? value * 1000 : value >= 1e12 && value < 1e14 ? value : NaN;
    if (Number.isNaN(ms)) return null;
    const date = new Date(ms);
    if (Number.isNaN(date.getTime())) return null;
    return dateFromParts(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(), date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds(), date.getUTCMilliseconds());
  }
  if (typeof value !== "string") return null;
  const s = value.trim();
  if (s.length === 0 || s.length > 40) return null;
  const iso = ISO_DATE.exec(s);
  if (iso) {
    let offset = 0;
    const zone = iso[8];
    if (zone && iso[4] === undefined) return null; // a time zone only makes sense with a time
    if (zone && zone.toUpperCase() !== "Z") {
      const digits = zone.slice(1).replace(":", "");
      const oh = Number(digits.slice(0, 2));
      const om = digits.length > 2 ? Number(digits.slice(2, 4)) : 0;
      if (oh > 14 || om > 59) return null;
      offset = (zone[0] === "-" ? -1 : 1) * (oh * 60 + om);
    }
    return dateFromParts(
      Number(iso[1]),
      Number(iso[2]),
      Number(iso[3]),
      iso[4] ? Number(iso[4]) : 0,
      iso[5] ? Number(iso[5]) : 0,
      iso[6] ? Number(iso[6]) : 0,
      iso[7] ? Number(iso[7].slice(0, 3).padEnd(3, "0")) : 0,
      offset,
    );
  }
  const bg = BG_DATE.exec(s);
  if (bg) return dateFromParts(Number(bg[3]), Number(bg[2]), Number(bg[1]));
  return null;
}

// ------------------------------------------------------------------ salary

/**
 * A positive amount: a number, or a numeric string such as "1500", "1 500", "1,500", "1.500" (the Bulgarian
 * thousands dot), "1.500,50", "1,500.50" or "1500,50". Otherwise null.
 * A group of exactly three digits after a separator is thousands: money is never written with three decimals, so
 * "1.500" is 1500 and not 1.5. A leading zero ("0.500") is a decimal, never a thousands group.
 */
export function parseMoney(value: unknown): number | null {
  let n: number;
  if (typeof value === "number") n = value;
  else if (typeof value === "string") {
    const s = value.trim().replace(/[\s ]/g, "");
    if (/^[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(s)) n = Number(s.replace(/,/g, ""));
    else if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s)) n = Number(s.replace(/\./g, "").replace(",", "."));
    else if (/^\d+([.,]\d+)?$/.test(s)) n = Number(s.replace(",", "."));
    else return null;
  } else return null;
  if (!Number.isFinite(n) || n <= 0 || n > 100_000_000) return null;
  return Math.round(n * 100) / 100;
}

/**
 * What a recognised period is written as after the currency. The text built here is shown AS IT IS in both the
 * Bulgarian and the English interface (a card cannot translate a free string), so it carries no word of either
 * language: a monthly pay, the usual one on Bulgarian ads, is written with no period at all ("1000 - 1500 BGN"), and
 * the others get a short symbol. "/h" (hour) and "/d" (day) are symbols; "/wk" and "/yr" are English abbreviations
 * that Bulgarian readers usually understand but that are not Bulgarian. Showing them in the language of the page
 * needs the card to translate a period token, which this free-text field cannot carry (see the report's openItems).
 * A period the actor gives that is not recognised is left out, and a currency is never guessed.
 */
const PERIODS: [RegExp, string][] = [
  [/^(month|monthly|per month|месец|месечно|на месец|мес\.?)$/i, ""],
  [/^(year|yearly|annual|annually|per year|per annum|година|годишно|на година)$/i, "/yr"],
  [/^(hour|hourly|per hour|час|на час|почасово)$/i, "/h"],
  [/^(day|daily|per day|ден|дневно|на ден)$/i, "/d"],
  [/^(week|weekly|per week|седмица|седмично|на седмица)$/i, "/wk"],
];

export type SalaryParts = { text?: unknown; min?: unknown; max?: unknown; currency?: unknown; period?: unknown };

/**
 * One line of salary text. A site that already gives one string (jobs.bg "4000 - 7000 BGN", LinkedIn `salary`)
 * wins as it is (capped at 100 characters). Otherwise it is built from min / max / currency / period:
 * "500 - 1000 BGN", "15.5+ BGN/h", "1500+ BGN", "≤ 2500 BGN" (period symbols: see PERIODS). The currency is never
 * guessed, and an unknown period is left out.
 * Returns null when there is no usable amount.
 */
export function salaryText(parts: SalaryParts): string | null {
  const text = cleanLine(parts.text, 100);
  if (text) return text;
  const a = parseMoney(parts.min);
  const b = parseMoney(parts.max);
  if (a === null && b === null) return null;
  let range: string;
  if (a !== null && b !== null) {
    const [lo, hi] = a <= b ? [a, b] : [b, a];
    range = lo === hi ? `${lo}` : `${lo} - ${hi}`;
  } else if (a !== null) range = `${a}+`;
  else range = `≤ ${b}`;
  let currency = cleanLine(parts.currency, 8);
  if (currency && /^[a-z]{3}$/i.test(currency)) currency = currency.toUpperCase();
  const periodText = cleanLine(parts.period, 30);
  const period = periodText ? PERIODS.find(([re]) => re.test(periodText))?.[1] : undefined;
  let out = range;
  if (currency) out += ` ${currency}`;
  if (period) out += period; // already starts with "/": "/h", "/d", "/wk", "/yr"
  return out;
}
