import { describe, expect, it } from "vitest";
import { normalizeSkill, type SkillKey } from "@/lib/contracts";
import { composeStoredJobCards } from "@/lib/jobs/board-feed";
import type { ExternalJobRow } from "@/lib/jobs/types";

const now = new Date("2026-11-29T12:00:00Z");
const feed = { levels: new Map<SkillKey, number>(), now, siteName: (source: string) => source };

function job(id: string, overrides: Partial<ExternalJobRow> = {}): ExternalJobRow {
  return {
    id, source: "dev.bg", sourceJobId: id, url: `https://dev.bg/jobs/${id}`, title: `Junior developer ${id}`,
    company: null, city: null, salaryText: null, postedAt: "2026-11-23", description: null, techStack: [],
    fetchedAt: "2026-11-28T12:00:00Z", jobProfileId: null, ...overrides,
  };
}

describe("stored board feed", () => {
  it("fills an empty dream feed with recent active posts, newest first and unique by canonical URL", () => {
    const recentJobs = [
      job("older"), job("new", { postedAt: "2026-11-27" }),
      job("duplicate", { url: "https://dev.bg/jobs/new/?utm_source=test" }),
      job("closed", { closed: true }), job("expired", { validThrough: "2026-11-28" }),
      job("stale", { postedAt: "2026-10-01" }), job("notice", { description: "No longer accepting applications" }),
      job("unposted", { postedAt: null }), job("unsafe", { url: "http://dev.bg/jobs/unsafe" }),
    ];
    const { cards, hasDreamMatches } = composeStoredJobCards({ ...feed, dreamJobs: [], recentJobs });
    expect(hasDreamMatches).toBe(false);
    expect(cards.map(card => card.id)).toEqual(["new", "older", "unposted"]);
    expect(cards.every(card => card.href === card.originalUrl)).toBe(true);
  });

  it("puts dream matches ahead of the recent feed and removes their duplicates", () => {
    const shared = job("dream");
    const { cards, hasDreamMatches } = composeStoredJobCards({
      ...feed, dreamJobs: [job("closed-dream", { closed: true }), shared],
      recentJobs: [job("recent", { postedAt: "2026-11-27" }), shared, job("extra")], limit: 2,
    });
    expect(hasDreamMatches).toBe(true);
    expect(cards.map(card => card.id)).toEqual(["dream", "recent"]);
  });

  it("ranks the selected recent posts by fit when skills are available", () => {
    const result = composeStoredJobCards({ ...feed, levels: new Map([[normalizeSkill("React"), 100]]), dreamJobs: [],
      recentJobs: [job("recent", { postedAt: "2026-11-27", techStack: ["Python"] }), job("fit", { techStack: ["React"] })] });
    expect(result.cards.map(card => card.id)).toEqual(["fit", "recent"]);
  });
});
