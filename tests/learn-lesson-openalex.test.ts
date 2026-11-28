import { describe, expect, it, vi } from "vitest";
import { createOpenAlexClient, type OpenAlexCache } from "@/lib/openalex/client";

const work = {
  id: "https://openalex.org/W2037272049",
  title: "Testing layouts",
  publication_year: 2024,
  abstract_inverted_index: { "layout.": [2], Test: [0], the: [1] },
  open_access: { oa_url: "https://example.test/study" },
};
const topic = {
  id: "https://openalex.org/T12799", display_name: "Layout design", description: "A topic about layouts.",
};

describe("OpenAlex lesson sources", () => {
  it("batches exact ids by entity, selects only citation fields and reuses the cache across request orders", async () => {
    const fetch = vi.fn(async (request: RequestInfo | URL) => {
      const { pathname } = new URL(String(request));
      const results = pathname === "/works" ? [work, { ...work, id: "W2" }, { id: "W5" }]
        : [topic, { ...topic, id: "T1" }];
      return Response.json({ results });
    });
    const saved = new Map<string, unknown>();
    const cache: OpenAlexCache = {
      get: async (key) => saved.get(key) ?? null,
      set: async (key, value) => { saved.set(key, value); },
    };
    const client = createOpenAlexClient({ fetch, cache, apiKey: "private" });

    const ids = ["W2037272049", "T12799", "W5", "W9", "T9", "T12799", "W3|W4", "A1"];
    const sources = await client.lookupSources(ids);
    const paths = new Map(fetch.mock.calls.map(([url]) => {
      const { pathname, searchParams } = new URL(String(url));
      return [pathname, searchParams];
    }));
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(paths.get("/works")?.get("filter")).toBe("ids.openalex:W2037272049|W5|W9");
    expect(paths.get("/topics")?.get("filter")).toBe("ids.openalex:T12799|T9");
    expect(paths.get("/works")?.get("select")?.split(",")).toContain("abstract_inverted_index");
    expect(paths.get("/works")?.get("select")?.split(",")).not.toContain("cited_by_count");
    expect(paths.get("/topics")?.get("select")).toBe("id,display_name,description");
    expect([...saved.keys()].join(" ")).not.toContain("private");
    expect(sources).toEqual([
      { id: "W2037272049", title: work.title, year: 2024, url: work.open_access.oa_url, abstract: "Test the layout." },
      { id: "T12799", title: topic.display_name, year: null, url: "https://openalex.org/T12799", abstract: topic.description },
    ]);
    expect(await client.lookupSources([...ids].reverse())).toEqual([...sources].reverse());
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("preserves results from the working endpoint when the other endpoint and the cache fail", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const fetch = vi.fn(async (request: RequestInfo | URL) => {
        if (new URL(String(request)).pathname === "/works") throw new Error("Network error");
        return Response.json({ results: [topic] });
      });
      const cache = {
        get: async () => { throw new Error("Cache read failed"); },
        set: async () => { throw new Error("Cache write failed"); },
      };
      const client = createOpenAlexClient({ fetch, cache });
      expect(await client.lookupSources(["W1", "T12799"])).toEqual([expect.objectContaining({ id: "T12799" })]);
      expect(await client.lookupSources(["T1,bad:true", "P1"])).toEqual([]);
      expect(fetch).toHaveBeenCalledTimes(2);
    } finally {
      errors.mockRestore();
    }
  });
});
