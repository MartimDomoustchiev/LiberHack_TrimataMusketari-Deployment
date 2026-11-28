import type { OpenAlexClient } from "@/lib/openalex/client";
import type { PackTopic, PackWork, PathTarget, SourcePack } from "./types";

/**
 * Step 1 of path generation: collect a small, cheap pack of OpenAlex material for the target job.
 *
 * Topic search is noisy (e.g. "web development" ranks "Semantic Web" first), so we search by the job
 * title AND its top skills, keep several candidate topics with their keywords, and let the AI pick.
 * Works come from the best-matching topics and serve as citable further reading.
 * At most MAX_TOPIC_SEARCHES + MAX_WORK_SEARCHES calls per path (each ~$0.001 of OpenAlex budget; cached).
 */

export const MAX_TOPIC_SEARCHES = 3;
export const MAX_WORK_SEARCHES = 4;
const MAX_TOPICS = 8;
const WORKS_PER_TOPIC = 3;
const MAX_WORKS = 10;

const hasLatin = (text: string) => /[a-z]/i.test(text);

/**
 * What OpenAlex is searched with. It only knows English, so: the English job title (given, or the title itself when
 * it is already in Latin script), then the heaviest requirements, each as its label when that is in Latin script,
 * otherwise as its normalized skill key ("public-speaking" -> "public speaking"). FOLLOWUPS.md #10, #11.
 */
export function searchTerms(target: PathTarget, englishTitle?: string | null): { title: string | null; skills: string[] } {
  const title = [englishTitle ?? "", target.title].map((t) => t.trim()).find((t) => t.length >= 2 && hasLatin(t)) ?? null;
  const skills = [...target.requirements]
    .sort((a, b) => b.weight - a.weight)
    .map((r) => {
      const label = r.label.trim();
      if (hasLatin(label)) return label;
      const key = String(r.skill).replace(/-/g, " ").trim();
      return hasLatin(key) ? key : "";
    })
    .filter(Boolean);
  return { title, skills };
}

/** The search phrases: the job title first, then the heaviest requirements (must-haves first). */
export function topicQueries(target: PathTarget, englishTitle?: string | null): string[] {
  const { title, skills } = searchTerms(target, englishTitle);
  // Nothing in Latin script at all: search the title as it is and let the AI decide what fits.
  const candidates = title || skills.length > 0 ? [title ?? "", ...skills] : [target.title.trim()];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const q of candidates) {
    const key = q.toLowerCase();
    if (q.length < 2 || seen.has(key)) continue;
    seen.add(key);
    out.push(q);
    if (out.length === MAX_TOPIC_SEARCHES) break;
  }
  return out;
}

/**
 * Lowercase words longer than 2 letters, cut to their first 5 letters so close forms match:
 * "developer" / "development", "designer" / "design" (job titles vs topic names).
 */
function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}+#]+/u)
    .filter((w) => w.length > 2)
    .map((w) => (w.length > 5 ? w.slice(0, 5) : w));
}

/** How well a topic matches the target: shared words between the target and the topic's name and keywords. */
export function topicScore(topic: PackTopic, target: PathTarget, englishTitle?: string | null): number {
  const { title, skills } = searchTerms(target, englishTitle);
  const wanted = new Set(words([title ?? target.title, ...skills, ...target.requirements.map((r) => r.label)].join(" ")));
  const have = new Set(words([topic.name, ...topic.keywords].join(" ")));
  let score = 0;
  for (const w of wanted) if (have.has(w)) score += 1;
  return score;
}

export async function buildSourcePack(target: PathTarget, openAlex: OpenAlexClient, opts: { englishTitle?: string | null } = {}): Promise<SourcePack> {
  const { englishTitle } = opts;
  const topicLists = await Promise.all(topicQueries(target, englishTitle).map((query) => openAlex.searchTopics({ query, perPage: 5 })));

  const byId = new Map<string, PackTopic>();
  for (const list of topicLists) {
    for (const t of list) {
      if (!byId.has(t.id)) byId.set(t.id, { id: t.id, name: t.name, keywords: t.keywords.slice(0, 8), field: t.field });
    }
  }
  // Best matches first; ties keep OpenAlex's order (stable sort). Topics that share no word with the target
  // are dropped when at least one topic does match (they only distract the AI); if none match, e.g. a title
  // in Bulgarian against English topics, all are kept and the AI decides.
  const ranked = [...byId.values()].map((t) => ({ t, score: topicScore(t, target, englishTitle) })).sort((a, b) => b.score - a.score);
  const anyMatch = ranked.some((r) => r.score > 0);
  const topics = ranked.filter((r) => !anyMatch || r.score > 0).map((r) => r.t).slice(0, MAX_TOPICS);

  const searchable = topics.filter((t) => topicScore(t, target, englishTitle) > 0).slice(0, MAX_WORK_SEARCHES);
  const workLists = await Promise.all(
    searchable.map((t) => openAlex.searchWorks({ query: t.keywords[0] ?? t.name, topicId: t.id, perPage: WORKS_PER_TOPIC })
      .then((ws) => ws.map((w): PackWork => ({ id: w.id, title: w.title, year: w.year, url: w.url, abstract: w.abstract, topicId: t.id })))),
  );

  const works: PackWork[] = [];
  const seenWorks = new Set<string>();
  for (const w of workLists.flat()) {
    if (seenWorks.has(w.id)) continue;
    seenWorks.add(w.id);
    works.push(w);
    if (works.length === MAX_WORKS) break;
  }
  return { topics, works };
}

/** Every id the AI may cite: topics and works that are really in the pack. */
export function packIds(pack: SourcePack): Set<string> {
  return new Set([...pack.topics.map((t) => t.id), ...pack.works.map((w) => w.id)]);
}
