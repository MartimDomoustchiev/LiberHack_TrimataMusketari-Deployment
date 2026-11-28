import { z } from "zod";

/**
 * Pure helpers for the OpenAlex API (https://api.openalex.org): building URLs, cleaning search text,
 * and turning responses into the small shapes the path generator sends to the AI.
 * No network, no database, so everything here is unit-tested in tests/learn-openalex.test.ts.
 */

export const OPENALEX_BASE = "https://api.openalex.org";

/** A research topic: the best material for structuring chapters (its keywords more than its description). */
export type OpenAlexTopic = {
  id: string; // short id, e.g. "T12799"
  name: string;
  description: string;
  keywords: string[];
  field: string | null;
  subfield: string | null;
  worksCount: number;
};

/** A paper, book or report a lesson can cite as further reading. */
export type OpenAlexWork = {
  id: string; // short id, e.g. "W2037272049"
  title: string;
  year: number | null;
  citedBy: number;
  url: string;
  abstract: string;
  keywords: string[];
};

/** The fields needed to cite a work or topic and ground lesson generation. */
export type OpenAlexSource = { id: string; title: string; year: number | null; url: string; abstract: string };

const MAX_QUERY_LENGTH = 100;
const TOPIC_ID = /^T\d{1,8}$/;

/** "https://openalex.org/T12799" -> "T12799". Returns "" for anything that isn't an OpenAlex id. */
export function shortId(id: unknown): string {
  if (typeof id !== "string") return "";
  const m = /([TWASIPCF]\d{1,12})$/.exec(id.trim());
  return m ? m[1] : "";
}

export function isTopicId(id: string): boolean {
  return TOPIC_ID.test(id);
}

/**
 * Search text from users or the AI, made safe for OpenAlex: no quotes, brackets or boolean operators
 * (queries with many of them cost more and are rate-limited harder), collapsed spaces, capped length.
 */
export function cleanQuery(q: string): string {
  return q
    .replace(/["'()[\]{}*~^|\\:]/g, " ")
    .replace(/\b(AND|OR|NOT)\b/g, (w) => w.toLowerCase())
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_QUERY_LENGTH)
    .trim();
}

/**
 * OpenAlex ships abstracts as an inverted index ({ word: [positions] }) for legal reasons.
 * This puts the words back in order, drops markup some publishers leave in, and caps the length
 * so a prompt with several abstracts stays small.
 */
export function rebuildAbstract(index: Record<string, number[]> | null | undefined, maxWords = 220): string {
  if (!index || typeof index !== "object") return "";
  const placed: [number, string][] = [];
  for (const [word, positions] of Object.entries(index)) {
    if (!Array.isArray(positions)) continue;
    for (const p of positions) if (Number.isInteger(p) && p >= 0) placed.push([p, word]);
  }
  placed.sort((a, b) => a[0] - b[0]);
  const words = placed.map(([, w]) => w.replace(/<[^>]*>/g, "")).filter(Boolean);
  const text = words.slice(0, maxWords).join(" ").replace(/\s+/g, " ").trim();
  return words.length > maxWords ? `${text} …` : text;
}

const NamedRef = z.object({ display_name: z.string() }).nullish();
const Keyword = z.object({ display_name: z.string() });

const RawTopic = z.object({
  id: z.string(),
  display_name: z.string(),
  description: z.string().nullish(),
  keywords: z.array(Keyword).nullish(),
  field: NamedRef,
  subfield: NamedRef,
  works_count: z.number().nullish(),
});

const RawWork = z.object({
  id: z.string(),
  title: z.string().nullish(),
  display_name: z.string().nullish(),
  publication_year: z.number().nullish(),
  cited_by_count: z.number().nullish(),
  doi: z.string().nullish(),
  abstract_inverted_index: z.record(z.string(), z.array(z.number())).nullish(),
  open_access: z.object({ oa_url: z.string().nullish() }).nullish(),
  primary_location: z.object({ landing_page_url: z.string().nullish() }).nullish(),
  keywords: z.array(Keyword).nullish(),
});

const ListResponse = z.object({ results: z.array(z.unknown()) });

function isHttpUrl(u: string | null | undefined): u is string {
  return typeof u === "string" && /^https?:\/\/\S+$/i.test(u);
}

/** The link a learner can open: the free full text first, then the DOI, then the publisher page, then OpenAlex itself. */
export function workUrl(raw: z.infer<typeof RawWork>): string {
  const candidates = [raw.open_access?.oa_url, raw.doi, raw.primary_location?.landing_page_url];
  return candidates.find(isHttpUrl) ?? `https://openalex.org/${shortId(raw.id)}`;
}

/** Every result that doesn't have the expected shape is skipped, never thrown on. */
export function parseTopics(json: unknown): OpenAlexTopic[] {
  const list = ListResponse.safeParse(json);
  if (!list.success) return [];
  const out: OpenAlexTopic[] = [];
  for (const item of list.data.results) {
    const r = RawTopic.safeParse(item);
    if (!r.success) continue;
    const id = shortId(r.data.id);
    if (!isTopicId(id)) continue;
    out.push({
      id,
      name: r.data.display_name.trim(),
      description: (r.data.description ?? "").trim().slice(0, 600),
      keywords: (r.data.keywords ?? []).map((k) => k.display_name.trim()).filter(Boolean).slice(0, 12),
      field: r.data.field?.display_name ?? null,
      subfield: r.data.subfield?.display_name ?? null,
      worksCount: r.data.works_count ?? 0,
    });
  }
  return out;
}

export function parseWorks(json: unknown): OpenAlexWork[] {
  const list = ListResponse.safeParse(json);
  if (!list.success) return [];
  const out: OpenAlexWork[] = [];
  for (const item of list.data.results) {
    const r = RawWork.safeParse(item);
    if (!r.success) continue;
    const id = shortId(r.data.id);
    const title = (r.data.title ?? r.data.display_name ?? "").replace(/<[^>]*>/g, "").trim();
    if (!id.startsWith("W") || !title) continue;
    out.push({
      id,
      title: title.slice(0, 300),
      year: r.data.publication_year ?? null,
      citedBy: r.data.cited_by_count ?? 0,
      url: workUrl(r.data),
      abstract: rebuildAbstract(r.data.abstract_inverted_index),
      keywords: (r.data.keywords ?? []).map((k) => k.display_name.trim()).filter(Boolean).slice(0, 8),
    });
  }
  return out;
}

export type TopicSearch = { query: string; perPage?: number };
export type WorkSearch = { query: string; topicId?: string; perPage?: number };

/** Path and query of a topic search, without the API key (so it can also be the cache key). */
export function topicsPath({ query, perPage = 8 }: TopicSearch): string | null {
  const q = cleanQuery(query);
  if (q.length < 2) return null;
  const params = new URLSearchParams({ search: q, per_page: String(clampPerPage(perPage)) });
  return `/topics?${params.toString()}`;
}

/**
 * Path and query of a works search: only works with an abstract, in English or Bulgarian (what our learners
 * can read), most cited first, inside one topic when given.
 */
export function worksPath({ query, topicId, perPage = 5 }: WorkSearch): string | null {
  const q = cleanQuery(query);
  if (q.length < 2) return null;
  const filters = ["has_abstract:true", "language:en|bg"];
  if (topicId && isTopicId(topicId)) filters.push(`primary_topic.id:${topicId}`);
  const params = new URLSearchParams({
    search: q,
    filter: filters.join(","),
    sort: "cited_by_count:desc",
    per_page: String(clampPerPage(perPage)),
    select: "id,title,display_name,publication_year,cited_by_count,doi,abstract_inverted_index,open_access,primary_location,keywords",
  });
  return `/works?${params.toString()}`;
}

/** A sorted, deduplicated batch of ids gives the same cache key regardless of their original order. */
export function idsPath(entity: "topics" | "works", ids: readonly string[]): string | null {
  const pattern = entity === "topics" ? /^T\d{1,8}$/ : /^W\d{1,12}$/;
  const batch = [...new Set(ids.filter((id) => pattern.test(id)))].sort().slice(0, 100);
  if (!batch.length) return null;
  const params = new URLSearchParams({
    filter: `ids.openalex:${batch.join("|")}`,
    per_page: String(batch.length),
    select: entity === "topics"
      ? "id,display_name,description"
      : "id,title,display_name,publication_year,abstract_inverted_index,open_access,doi,primary_location",
  });
  return `/${entity}?${params.toString()}`;
}

function clampPerPage(n: number): number {
  return Math.max(1, Math.min(25, Math.floor(n) || 1));
}
