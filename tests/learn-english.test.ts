import { describe, expect, it, vi } from "vitest";
import type { generateStructured } from "@/lib/ai/claude";
import { normalizeSkill as k } from "@/lib/contracts";
import { englishSearchTitle } from "@/lib/learn/english";
import { generatePathSkeleton } from "@/lib/learn/generate";
import { searchTerms, topicQueries } from "@/lib/learn/sources";
import type { PathTarget } from "@/lib/learn/types";
import type { OpenAlexClient } from "@/lib/openalex/client";

describe("englishSearchTitle", () => {
  it("uses a Latin-script title as it is, without the AI", async () => {
    const run = vi.fn();
    expect(await englishSearchTitle("  Frontend   developer ", run)).toBe("Frontend developer");
    expect(run).not.toHaveBeenCalled();
  });

  it("translates a Cyrillic title and keeps only a clean English answer", async () => {
    expect(await englishSearchTitle("Медицинска сестра", async () => " Registered nurse\n")).toBe("Registered nurse");
    expect(await englishSearchTitle("Медицинска сестра", async () => "Медицинска сестра")).toBeNull();
    expect(await englishSearchTitle("Медицинска сестра", async () => { throw new Error("down"); })).toBeNull();
    expect(await englishSearchTitle(" ", async () => "x")).toBeNull();
  });
});

describe("OpenAlex search terms (FOLLOWUPS.md #10, #11)", () => {
  const bg: PathTarget = {
    title: "Медицинска сестра",
    level: "junior",
    requirements: [
      { skill: k("Patient care"), label: "Грижа за пациенти", weight: 3, minLevel: 60 },
      { skill: k("Първа помощ"), label: "Първа помощ", weight: 2, minLevel: 50 },
      { skill: k("Anatomy"), label: "Anatomy", weight: 1, minLevel: 40 },
    ],
  };

  it("searches with English skill keys when the labels are in Cyrillic, and skips what has no Latin form", () => {
    expect(searchTerms(bg)).toEqual({ title: null, skills: ["patient care", "Anatomy"] });
    expect(topicQueries(bg)).toEqual(["patient care", "Anatomy"]);
    expect(topicQueries(bg, "Registered nurse")).toEqual(["Registered nurse", "patient care", "Anatomy"]);
  });

  it("still searches a Cyrillic title as it is when nothing has a Latin form", () => {
    expect(topicQueries({ title: "Медицинска сестра", level: "junior", requirements: [] })).toEqual(["Медицинска сестра"]);
  });

  it("asks for an English title only for a non-Latin title and searches OpenAlex with it", async () => {
    const queries: string[] = [];
    const openAlex: OpenAlexClient = { searchTopics: async ({ query }) => { queries.push(query); return []; }, searchWorks: async () => [] };
    const generate = (async () => { throw new Error("no AI in this test"); }) as unknown as typeof generateStructured;
    const englishTitle = vi.fn(async () => "Registered nurse");
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    await generatePathSkeleton({ target: { ...bg, requirements: [] }, levels: new Map(), lang: "bg" }, { openAlex, generate, englishTitle });
    expect(englishTitle).toHaveBeenCalledWith("Медицинска сестра");
    expect(queries).toEqual(["Registered nurse"]);

    await generatePathSkeleton({ target: { title: "Nurse", level: "junior", requirements: [] }, levels: new Map(), lang: "en" }, { openAlex, generate, englishTitle });
    expect(englishTitle).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });
});
