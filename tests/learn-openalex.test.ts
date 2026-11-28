import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createOpenAlexClient, retryDelayMs, type OpenAlexCache } from "@/lib/openalex/client";
import { cleanQuery, parseTopics, parseWorks, rebuildAbstract, shortId, topicsPath, worksPath } from "@/lib/openalex/parse";

const fixture = (name: string): unknown => JSON.parse(readFileSync(new URL(`./fixtures/v3/${name}`, import.meta.url), "utf8"));

describe("OpenAlex parsing", () => {
  it("rebuilds an abstract from the inverted index, in order, without markup", () => {
    expect(rebuildAbstract({ apps: [1], "<jats:p>Web": [0], native: [4], vs: [3], are: [2] })).toBe("Web apps are vs native");
    expect(rebuildAbstract(null)).toBe("");
    expect(rebuildAbstract({ a: [0], b: [1], c: [2] }, 2)).toBe("a b …");
  });

  it("shortens OpenAlex ids and rejects anything else", () => {
    expect(shortId("https://openalex.org/T12799")).toBe("T12799");
    expect(shortId("W2037272049")).toBe("W2037272049");
    expect(shortId("https://evil.example/")).toBe("");
    expect(shortId(42)).toBe("");
  });

  it("strips search operators and caps the query", () => {
    expect(cleanQuery('  "web" AND (react) OR  NOT x  ')).toBe("web and react or not x");
    expect(cleanQuery("a".repeat(300))).toHaveLength(100);
  });

  it("parses the topics fixture into short ids, names and keywords", () => {
    const topics = parseTopics(fixture("openalex-topics.json"));
    expect(topics.length).toBe(3);
    expect(topics.map((t) => t.id)).toContain("T12799");
    const web = topics.find((t) => t.id === "T12799")!;
    expect(web.name).toBe("Mobile and Web Applications");
    expect(web.keywords).toContain("web development");
    expect(web.field).toBe("Computer Science");
  });

  it("parses the works fixture with a readable abstract and an open link", () => {
    const works = parseWorks(fixture("openalex-works.json"));
    expect(works.length).toBe(3);
    for (const w of works) {
      expect(w.id).toMatch(/^W\d+$/);
      expect(w.url).toMatch(/^https?:\/\//);
      expect(w.abstract.length).toBeGreaterThan(20);
    }
    const native = works.find((w) => w.id === "W2037272049")!;
    expect(native.abstract).toBe("Web apps are cheaper to develop and deploy than native apps, but can they match the native user experience?");
  });

  it("skips malformed results instead of throwing", () => {
    expect(parseTopics({ results: [{ id: 5 }, { id: "https://openalex.org/T1", display_name: "Ok" }] }).map((t) => t.id)).toEqual(["T1"]);
    expect(parseWorks("nonsense")).toEqual([]);
    expect(parseWorks({ results: [{ id: "https://openalex.org/W1" }] })).toEqual([]); // no title
  });

  it("builds search paths with only safe filters", () => {
    expect(topicsPath({ query: "x" })).toBeNull();
    const works = worksPath({ query: "web apps", topicId: "T12799" })!;
    expect(works).toContain("primary_topic.id%3AT12799");
    expect(works).toContain("language%3Aen%7Cbg");
    expect(worksPath({ query: "web apps", topicId: "T1,has_fulltext:true" })).not.toContain("has_fulltext");
  });
});

describe("OpenAlex client", () => {
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

  it("sends the key as a Bearer header but never puts it in the cache key", async () => {
    const fetchFn = vi.fn(async () => ok(fixture("openalex-topics.json")));
    const keys: string[] = [];
    const cache: OpenAlexCache = { get: async () => null, set: async (k) => void keys.push(k) };
    const client = createOpenAlexClient({ apiKey: "secret-key", cache, fetch: fetchFn as unknown as typeof fetch });
    const topics = await client.searchTopics({ query: "web development" });
    expect(topics.length).toBe(3);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).not.toContain("secret-key");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer secret-key");
    expect(keys).toHaveLength(1);
    expect(keys[0]).not.toContain("secret-key");
  });

  it("answers from the cache without calling OpenAlex", async () => {
    const fetchFn = vi.fn();
    const cache: OpenAlexCache = { get: async () => fixture("openalex-works.json"), set: async () => undefined };
    const client = createOpenAlexClient({ cache, fetch: fetchFn as unknown as typeof fetch });
    expect((await client.searchWorks({ query: "web apps" })).length).toBe(3);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("retries once after a 429, waiting as the server asks (0.2-2 s)", async () => {
    const replies = [new Response("busy", { status: 429, headers: { "retry-after": "0" } }), ok(fixture("openalex-topics.json"))];
    const fetchFn = vi.fn(async () => replies.shift()!);
    const client = createOpenAlexClient({ fetch: fetchFn as unknown as typeof fetch });
    expect((await client.searchTopics({ query: "web development" })).length).toBe(3);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect([retryDelayMs("0"), retryDelayMs("1"), retryDelayMs("30"), retryDelayMs(null), retryDelayMs("soon")]).toEqual([200, 1000, 2000, 1000, 1000]);
  });

  it("returns an empty list when OpenAlex fails or the cache breaks", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const broken: OpenAlexCache = { get: async () => { throw new Error("db down"); }, set: async () => { throw new Error("db down"); } };
    const down = createOpenAlexClient({ cache: broken, fetch: (async () => new Response("busy", { status: 429, headers: { "retry-after": "0" } })) as unknown as typeof fetch });
    expect(await down.searchTopics({ query: "nursing" })).toEqual([]);
    const offline = createOpenAlexClient({ fetch: (async () => { throw new Error("offline"); }) as unknown as typeof fetch });
    expect(await offline.searchWorks({ query: "nursing" })).toEqual([]);
    errors.mockRestore();
  });
});
