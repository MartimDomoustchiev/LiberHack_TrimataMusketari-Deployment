import {
  idsPath, OPENALEX_BASE, parseTopics, parseWorks, topicsPath, worksPath,
  type OpenAlexSource, type OpenAlexTopic, type OpenAlexWork, type TopicSearch, type WorkSearch,
} from "./parse";

/** Where responses are kept. `get` returns null when nothing fresh is saved. Errors are swallowed by the client. */
export type OpenAlexCache = {
  get(key: string): Promise<unknown | null>;
  set(key: string, payload: unknown): Promise<void>;
};

export type OpenAlexClientOptions = {
  /** Free key from openalex.org. Optional, but without it the daily budget is about 10x smaller. */
  apiKey?: string;
  cache?: OpenAlexCache;
  fetch?: typeof fetch;
  timeoutMs?: number;
};

export type OpenAlexClient = {
  searchTopics(search: TopicSearch): Promise<OpenAlexTopic[]>;
  searchWorks(search: WorkSearch): Promise<OpenAlexWork[]>;
};

export type OpenAlexLookupClient = OpenAlexClient & {
  lookupSources(ids: readonly string[]): Promise<OpenAlexSource[]>;
};

/**
 * A small OpenAlex client. It never throws: a failed or slow call returns an empty list, so the path
 * generator simply works with fewer sources. Responses are cached by their path, which never contains the key.
 */
export function createOpenAlexClient({ apiKey, cache, fetch: fetchFn = fetch, timeoutMs = 8_000 }: OpenAlexClientOptions = {}): OpenAlexLookupClient {
  async function getJson(path: string): Promise<unknown | null> {
    if (cache) {
      try {
        const hit = await cache.get(path);
        if (hit !== null && hit !== undefined) return hit;
      } catch {
        // a broken cache must never break a search
      }
    }
    try {
      const res = await fetchFn(`${OPENALEX_BASE}${path}`, {
        headers: {
          Accept: "application/json",
          "User-Agent": "OneForAll/1.0",
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        console.error(`[openalex] ${res.status} for ${path.split("?")[0]}`);
        return null;
      }
      const json: unknown = await res.json();
      if (cache) await cache.set(path, json).catch(() => undefined);
      return json;
    } catch {
      console.error("[openalex] request failed");
      return null;
    }
  }

  return {
    async searchTopics(search) {
      const path = topicsPath(search);
      return path ? parseTopics(await getJson(path)) : [];
    },
    async searchWorks(search) {
      const path = worksPath(search);
      return path ? parseWorks(await getJson(path)) : [];
    },
    async lookupSources(ids) {
      const topicPath = idsPath("topics", ids);
      const workPath = idsPath("works", ids);
      const [topics, works] = await Promise.all([
        topicPath ? getJson(topicPath) : null,
        workPath ? getJson(workPath) : null,
      ]);
      const byId = new Map<string, OpenAlexSource>();
      for (const { id, title, year, url, abstract } of parseWorks(works)) {
        byId.set(id, { id, title, year, url, abstract });
      }
      for (const { id, name, description } of parseTopics(topics)) {
        if (name) byId.set(id, { id, title: name, year: null, url: `https://openalex.org/${id}`, abstract: description });
      }
      // OpenAlex can return a different id when a work was merged. Cite only requested ids that came back.
      return [...new Set(ids)].flatMap((id) => byId.get(id) ?? []);
    },
  };
}
