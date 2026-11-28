import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PositionsSection } from "@/components/career/positions-section";
import {
  APPLY_NOW_MIN_PERCENT,
  LISTING_MIN_LEVEL,
  MODEL_QUIET_AFTER,
  MODEL_QUIET_MS,
  RECOMMEND_MIN_PERCENT,
  buildPositionRows,
  canApplyNow,
  chapterProgressFromRows,
  isCachedFresh,
  isModelQuiet,
  listingLevel,
  listingToJobProfile,
  listingUrlKey,
  loadAppliedListingIds,
  loadCachedProfiles,
  loadChapterProgress,
  loadLiveListings,
  mayShowFor,
  parseCachedProfile,
  resolveListingProfiles,
  sanitizeRequirements,
  scorePositions,
  skillsToRequirements,
  topGaps,
  type ChapterProgress,
  type ExtractFn,
  type Extraction,
  type PositionItem,
  type SaveFn,
} from "@/lib/career/positions";
import { EVIDENCE_LEVEL, normalizeSkill, type JobProfile, type Requirement, type SkillKey } from "@/lib/compat/contracts-shim";
import { cleanJobProfileInput, jobProfileFromRow } from "@/lib/compat/job-profiles-core";
import { defaultMinLevel } from "@/lib/compat/requirements-core";
import type { Listing } from "@/lib/listings";

// ---------------------------------------------------------------- mocks for the section's server-only neighbours (no network, no database, no AI)

const m = vi.hoisted(() => ({
  /** a Map-backed stand-in for the per-user ai_cache, so several "views" in one test share what was saved */
  cache: new Map<string, unknown>(),
  getOptionalUser: vi.fn(),
  loadSkillLevels: vi.fn(),
  extractRequirements: vi.fn(),
  saveJobProfile: vi.fn(),
  takeAiQuota: vi.fn(),
  readAiCache: vi.fn(),
  writeAiCache: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/session", () => ({ getOptionalUser: m.getOptionalUser }));
vi.mock("@/lib/career/t", async () => {
  const { careerEn } = await import("@/lib/i18n/career");
  return { getCareerT: async () => ({ lang: "en", c: careerEn, t: {} }) };
});
vi.mock("@/lib/compat/levels", () => ({ loadSkillLevels: m.loadSkillLevels }));
vi.mock("@/lib/compat/requirements", () => ({ extractRequirements: m.extractRequirements }));
vi.mock("@/lib/compat/job-profiles", () => ({ saveJobProfile: m.saveJobProfile, loadJobProfile: async () => null }));
vi.mock("@/lib/ai/cache", () => ({ cacheKey: (parts: unknown) => JSON.stringify(parts), readAiCache: m.readAiCache, writeAiCache: m.writeAiCache }));
vi.mock("@/lib/ai/usage", () => ({ takeAiQuota: m.takeAiQuota }));

// ---------------------------------------------------------------- fixtures (synthetic: fake companies, fake ids)

const k = normalizeSkill;
const NOW = new Date("2026-11-28T10:00:00Z");

function listing(over: Partial<Listing> & { id: string }): Listing {
  return {
    employer_id: "employer-1",
    company: "Example Ltd",
    title: `Role ${over.id}`,
    category: "engineering",
    kind: "internship",
    city: "София",
    workplace: "hybrid",
    schedule: "full_time",
    is_summer: false,
    paid: true,
    pay_text: "",
    term: "",
    who_can_apply: "",
    description: "",
    skills: [],
    status: "open",
    closes_at: null,
    created_at: "2026-11-20T08:00:00Z",
    ...over,
  };
}

const chapter = (over: Partial<ChapterProgress> & { id: string }): ChapterProgress => ({ level: "intern", done: false, position: 0, title: "To your first internship", ...over });

const levels = (entries: Record<string, number>) => new Map<SkillKey, number>(Object.entries(entries).map(([s, l]) => [k(s), l]));

/** profiles for the listings, built the way the app builds them from the listing's own skills */
function profilesFor(listings: Listing[]): Map<string, JobProfile> {
  return new Map(listings.map((l) => [l.id, { id: listingUrlKey(l.id), ...listingToJobProfile(l, skillsToRequirements(l.skills, listingLevel(l.kind))) }]));
}

// internship A: react + git (the user has both), internship B: react + figma (the user lacks figma), job C: react + git
const A = listing({ id: "a", title: "Frontend intern", skills: ["React", "Git"] });
const B = listing({ id: "b", title: "Design intern", skills: ["React", "Figma"], created_at: "2026-11-21T08:00:00Z" });
const C = listing({ id: "c", title: "Junior frontend", kind: "job", skills: ["React", "Git"], created_at: "2026-11-22T08:00:00Z" });
const D = listing({ id: "d", title: "No skills listed", skills: [] });
const LISTINGS = [A, B, C, D];
const MY_LEVELS = levels({ react: 60, git: 60 });

function rows(chapters: ChapterProgress[], over: Partial<Parameters<typeof scorePositions>[0]> = {}, hasEvidence = true) {
  const items = scorePositions({ listings: LISTINGS, profiles: profilesFor(LISTINGS), levels: MY_LEVELS, chapters, ...over });
  return { items, ...buildPositionRows(items, { applyNow: 6, recommended: 6 }, hasEvidence) };
}

// ---------------------------------------------------------------- a fake Supabase client (no network, records the filters)

type Reply = { data?: unknown; error?: { code?: string; message?: string } | null };
function fakeClient(tables: Record<string, Reply>) {
  const calls: { table: string; method: string; args: unknown[] }[] = [];
  const from = (table: string) => {
    const builder: unknown = new Proxy(
      {},
      {
        get(_target, prop) {
          if (prop === "then") {
            const reply = tables[table] ?? { data: null, error: { code: "PGRST205" } };
            return (resolve: (v: unknown) => void) => resolve({ data: reply.data ?? null, error: reply.error ?? null });
          }
          return (...args: unknown[]) => {
            calls.push({ table, method: String(prop), args });
            return builder;
          };
        },
      },
    );
    return builder;
  };
  return { client: { from } as unknown as SupabaseClient, calls };
}

// ---------------------------------------------------------------- the readiness rule

describe("listingLevel", () => {
  it("an internship needs the intern level and an entry-level job the junior level", () => {
    expect(listingLevel("internship")).toBe("intern");
    expect(listingLevel("job")).toBe("junior");
  });
});

describe("canApplyNow (the readiness rule)", () => {
  const ok = { percent: 80, hasRequirements: true };

  it("needs a FINISHED chapter at the listing's level or above", () => {
    expect(canApplyNow({ ...ok, level: "intern", chapters: [] })).toBe(false);
    expect(canApplyNow({ ...ok, level: "intern", chapters: [chapter({ id: "1", level: "intern", done: false })] })).toBe(false);
    expect(canApplyNow({ ...ok, level: "intern", chapters: [chapter({ id: "1", level: "intern", done: true })] })).toBe(true);
  });

  it("a chapter tagged intern opens internships but not junior jobs; junior or above opens both", () => {
    const internDone = [chapter({ id: "1", level: "intern", done: true })];
    expect(canApplyNow({ ...ok, level: "junior", chapters: internDone })).toBe(false);
    const juniorDone = [chapter({ id: "1", level: "intern", done: false }), chapter({ id: "2", level: "junior", done: true })];
    expect(canApplyNow({ ...ok, level: "junior", chapters: juniorDone })).toBe(true);
    expect(canApplyNow({ ...ok, level: "intern", chapters: juniorDone })).toBe(true);
    expect(canApplyNow({ ...ok, level: "junior", chapters: [chapter({ id: "3", level: "mid", done: true })] })).toBe(true);
  });

  it("needs at least 70% compatibility", () => {
    const done = [chapter({ id: "1", done: true })];
    expect(APPLY_NOW_MIN_PERCENT).toBe(70);
    expect(canApplyNow({ level: "intern", percent: 69, hasRequirements: true, chapters: done })).toBe(false);
    expect(canApplyNow({ level: "intern", percent: 70, hasRequirements: true, chapters: done })).toBe(true);
  });

  it("never when the listing has no requirements to compare against", () => {
    expect(canApplyNow({ level: "intern", percent: 100, hasRequirements: false, chapters: [chapter({ id: "1", done: true })] })).toBe(false);
  });
});

describe("DEN-4 done when: finishing chapter 1 moves matching internships into the apply-now row", () => {
  it("before chapter 1 is done nothing is in the apply-now row, but positions are still recommended", () => {
    const r = rows([chapter({ id: "1", level: "intern", done: false })]);
    expect(r.applyNow).toEqual([]);
    // 100% (newest first), then 50%
    expect(r.recommended.map((i) => i.listing.id)).toEqual(["c", "a", "b"]);
  });

  it("after chapter 1 (intern) is done the internship you match moves up; the junior job and the weak match stay recommended", () => {
    const r = rows([chapter({ id: "1", level: "intern", done: true })]);
    expect(r.applyNow.map((i) => i.listing.id)).toEqual(["a"]); // 100% and an internship
    expect(r.applyNow[0].percent).toBe(100);
    const rec = r.recommended.map((i) => i.listing.id);
    expect(rec).toContain("c"); // 100% but a junior job: chapter 1 is only tagged intern
    expect(rec).toContain("b"); // an internship, but only 50%: react yes, figma no
    expect(rec).not.toContain("a"); // not repeated under recommended
  });

  it("finishing a junior-tagged chapter opens the junior job too", () => {
    const r = rows([chapter({ id: "1", level: "intern", done: true }), chapter({ id: "2", level: "junior", done: true, position: 1 })]);
    expect(r.applyNow.map((i) => i.listing.id).sort()).toEqual(["a", "c"]);
  });
});

describe("scorePositions / buildPositionRows", () => {
  it("ranks by compatibility, best first, and uses the real compatibility() engine", () => {
    const { items } = rows([]);
    expect(items.map((i) => [i.listing.id, i.percent])).toEqual([
      ["c", 100],
      ["a", 100],
      ["b", 50],
    ]);
  });

  it("a listing with no requirements gets no row at all (no bar instead of 0%)", () => {
    const { items } = rows([]);
    expect(items.some((i) => i.listing.id === "d")).toBe(false);
  });

  it("with no evidence at all both rows are empty (every score would be 0)", () => {
    const r = rows([chapter({ id: "1", done: true })], { levels: new Map() }, false);
    expect(r.applyNow).toEqual([]);
    expect(r.recommended).toEqual([]);
  });

  it("a position with nothing in common is not recommended", () => {
    const r = rows([], { levels: levels({ cooking: 90 }) });
    expect(r.recommended).toEqual([]);
  });

  it("'Recommended for you' has a real floor: just below it is not recommended, at it is (a weak match is not a recommendation)", () => {
    expect(RECOMMEND_MIN_PERCENT).toBe(40);
    const make = (id: string, percent: number): PositionItem => {
      const l = listing({ id });
      return { listing: l, profile: { id, ...listingToJobProfile(l, []) }, percent, compat: { percent, strengths: [], gaps: [] }, applyNow: false };
    };
    const r = buildPositionRows([make("p41", 41), make("p40", 40), make("p39", 39), make("p1", 1), make("p0", 0)], { applyNow: 6, recommended: 6 }, true);
    expect(r.recommended.map((i) => i.listing.id)).toEqual(["p41", "p40"]);
  });

  it("a user with only a little in common gets no 'recommended' row at all (20% of the skills is not a recommendation)", () => {
    const five = listing({ id: "five", skills: ["a1", "a2", "a3", "a4", "a5"] });
    const base = { listings: [five], profiles: profilesFor([five]), chapters: [] as ChapterProgress[] };
    const few = buildPositionRows(scorePositions({ ...base, levels: levels({ a1: 60 }) }), { applyNow: 6, recommended: 6 }, true);
    expect(few.recommended).toEqual([]);
    const enough = buildPositionRows(scorePositions({ ...base, levels: levels({ a1: 60, a2: 60 }) }), { applyNow: 6, recommended: 6 }, true);
    expect(enough.recommended.map((i) => i.listing.id)).toEqual(["five"]);
    expect(enough.recommended[0].percent).toBe(40);
  });

  it("listings the user already applied to are not suggested", () => {
    const r = rows([chapter({ id: "1", done: true })], { excludeIds: new Set(["a"]) });
    expect(r.items.map((i) => i.listing.id)).not.toContain("a");
    expect(r.applyNow).toEqual([]);
  });

  it("the limits apply, and apply-now listings beyond the limit are still recommended", () => {
    const many = ["m1", "m2", "m3"].map((id) => listing({ id, skills: ["React"] }));
    const items = scorePositions({ listings: many, profiles: profilesFor(many), levels: MY_LEVELS, chapters: [chapter({ id: "1", done: true })] });
    const r = buildPositionRows(items, { applyNow: 1, recommended: 5 }, true);
    expect(r.applyNow).toHaveLength(1);
    expect(r.recommended).toHaveLength(2);
    expect(new Set([...r.applyNow, ...r.recommended].map((i) => i.listing.id)).size).toBe(3);
  });

  it("a total cap (the slim row on /internships) keeps apply-now first and shows at most that many in all", () => {
    const items = rows([chapter({ id: "1", level: "intern", done: true }), chapter({ id: "2", level: "junior", done: true, position: 1 })]).items;
    const capped = buildPositionRows(items, { applyNow: 3, recommended: 3, total: 2 }, true);
    expect(capped.applyNow.map((i) => i.listing.id)).toEqual(["c", "a"]); // two apply-now listings fill the cap
    expect(capped.recommended).toEqual([]);
    const one = buildPositionRows(items, { applyNow: 3, recommended: 3, total: 3 }, true);
    expect(one.applyNow.length + one.recommended.length).toBe(3);
  });

  it("adding evidence for a missing skill raises the match on the next read", () => {
    const before = rows([]).items.find((i) => i.listing.id === "b")!.percent;
    const after = rows([], { levels: levels({ react: 60, git: 60, figma: 60 }) }).items.find((i) => i.listing.id === "b")!.percent;
    expect(before).toBe(50);
    expect(after).toBe(100);
  });
});

describe("topGaps", () => {
  it("collects what the best positions ask for and the person lacks, most missing first", () => {
    const { items } = rows([]);
    const gaps = topGaps(items);
    expect(gaps.map((g) => g.skill)).toEqual([k("figma")]);
    expect(gaps[0].weight).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------- chapters

describe("chapterProgressFromRows (the readiness rule: a PASSED interview is what finishes a chapter)", () => {
  const chapters = [
    { id: "ch2", position: 1, level: "junior", title: "To Junior" },
    { id: "ch1", position: 0, level: "intern", title: "To your first internship" },
  ];
  const stepsAllDone = [
    { chapter_id: "ch1", done: true },
    { chapter_id: "ch1", done: true },
    { chapter_id: "ch2", done: true },
    { chapter_id: "ch2", done: false },
  ];
  const doneOf = (out: ChapterProgress[]) => out.map((c) => [c.id, c.done]);

  it("while the interview table does not exist yet (null) only the steps decide: all steps done = done; sorted by position", () => {
    expect(doneOf(chapterProgressFromRows(chapters, stepsAllDone, null))).toEqual([
      ["ch1", true],
      ["ch2", false],
    ]);
    expect(chapterProgressFromRows(chapters, [], null).every((c) => !c.done)).toBe(true); // no steps: not done
  });

  it("once the interview table exists, finishing every step is NOT enough: the chapter is done only with a passed interview", () => {
    // ch1 has all its steps done, but nobody passed its interview
    expect(doneOf(chapterProgressFromRows(chapters, stepsAllDone, new Set()))).toEqual([
      ["ch1", false],
      ["ch2", false],
    ]);
    expect(doneOf(chapterProgressFromRows(chapters, stepsAllDone, new Set(["ch2"])))).toEqual([
      ["ch1", false],
      ["ch2", true],
    ]);
  });

  it("a passed interview finishes a chapter even when no step is done (a test-out chapter)", () => {
    expect(chapterProgressFromRows(chapters, [], new Set(["ch1"])).find((c) => c.id === "ch1")!.done).toBe(true);
  });

  it("an interview passed for a chapter that is not in the list is ignored", () => {
    expect(chapterProgressFromRows(chapters, stepsAllDone, new Set(["someone-elses-chapter"])).every((c) => !c.done)).toBe(true);
  });

  it("drops chapters with an unknown level or no id, keeps the title short", () => {
    const out = chapterProgressFromRows(
      [{ id: "x", level: "wizard" }, { level: "intern" }, { id: "ok", level: "intern", title: "T".repeat(500) }],
      [],
      null,
    );
    expect(out.map((c) => c.id)).toEqual(["ok"]);
    expect(out[0].title.length).toBe(120);
  });
});

describe("loadChapterProgress (tolerant, own rows only)", () => {
  const PATH = { id: "path-1" };

  it("returns [] when the chapters table does not exist yet", async () => {
    const { client } = fakeClient({ paths: { data: PATH }, path_chapters: { error: { code: "PGRST205" } } });
    expect(await loadChapterProgress(client, "user-1")).toEqual([]);
  });

  it("returns [] when the user has no path, or the paths read fails", async () => {
    expect(await loadChapterProgress(fakeClient({ paths: { data: null } }).client, "user-1")).toEqual([]);
    expect(await loadChapterProgress(fakeClient({ paths: { error: { code: "XX000" } } }).client, "user-1")).toEqual([]);
  });

  it("reads only this user's path, and falls back to the steps when the interview table is missing", async () => {
    const { client, calls } = fakeClient({
      paths: { data: PATH },
      path_chapters: { data: [{ id: "ch1", position: 0, level: "intern", title: "First" }] },
      path_steps: { data: [{ chapter_id: "ch1", done: true }] },
      chapter_interviews: { error: { code: "42P01" } },
    });
    const out = await loadChapterProgress(client, "user-1");
    expect(out).toEqual([{ id: "ch1", level: "intern", done: true, position: 0, title: "First" }]);
    expect(calls).toContainEqual({ table: "paths", method: "eq", args: ["user_id", "user-1"] });
    expect(calls).toContainEqual({ table: "path_chapters", method: "eq", args: ["path_id", "path-1"] });
    expect(calls).toContainEqual({ table: "path_steps", method: "eq", args: ["path_id", "path-1"] });
    expect(calls).toContainEqual({ table: "chapter_interviews", method: "eq", args: ["user_id", "user-1"] });
  });

  it("a passed interview finishes a chapter whose steps are not all done (test-out)", async () => {
    const { client } = fakeClient({
      paths: { data: PATH },
      path_chapters: { data: [{ id: "ch1", position: 0, level: "intern", title: "First" }] },
      path_steps: { data: [{ chapter_id: "ch1", done: false }] },
      chapter_interviews: { data: [{ chapter_id: "ch1" }] },
    });
    expect((await loadChapterProgress(client, "user-1"))[0].done).toBe(true);
  });

  it("without a pass and with steps unfinished a chapter is not done", async () => {
    const { client } = fakeClient({
      paths: { data: PATH },
      path_chapters: { data: [{ id: "ch1", position: 0, level: "intern", title: "First" }] },
      path_steps: { data: [{ chapter_id: "ch1", done: false }] },
      chapter_interviews: { data: [] },
    });
    expect((await loadChapterProgress(client, "user-1"))[0].done).toBe(false);
  });

  it("finished steps with the interview table present but NO pass: the chapter is not done", async () => {
    const { client } = fakeClient({
      paths: { data: PATH },
      path_chapters: { data: [{ id: "ch1", position: 0, level: "intern", title: "First" }] },
      path_steps: { data: [{ chapter_id: "ch1", done: true }, { chapter_id: "ch1", done: true }] },
      chapter_interviews: { data: [] },
    });
    expect((await loadChapterProgress(client, "user-1"))[0].done).toBe(false);
  });

  it("finished steps AND a passed interview: the chapter is done, and only this user's passes are asked for", async () => {
    const { client, calls } = fakeClient({
      paths: { data: PATH },
      path_chapters: { data: [{ id: "ch1", position: 0, level: "intern", title: "First" }] },
      path_steps: { data: [{ chapter_id: "ch1", done: true }] },
      chapter_interviews: { data: [{ chapter_id: "ch1" }] },
    });
    expect((await loadChapterProgress(client, "user-1"))[0].done).toBe(true);
    expect(calls).toContainEqual({ table: "chapter_interviews", method: "eq", args: ["passed", true] });
    expect(calls).toContainEqual({ table: "chapter_interviews", method: "eq", args: ["user_id", "user-1"] });
  });

  it("when the interview read fails in an unexpected way nothing counts as passed (fail closed: a positive claim needs a readable answer)", async () => {
    const { client } = fakeClient({
      paths: { data: PATH },
      path_chapters: { data: [{ id: "ch1", position: 0, level: "intern", title: "First" }] },
      path_steps: { data: [{ chapter_id: "ch1", done: true }] },
      chapter_interviews: { error: { code: "XX000" } },
    });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await loadChapterProgress(client, "user-1"))[0].done).toBe(false);
    spy.mockRestore();
  });

  it("never throws", async () => {
    const client = { from: () => { throw new Error("boom"); } } as unknown as SupabaseClient;
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await loadChapterProgress(client, "user-1")).toEqual([]);
    spy.mockRestore();
  });
});

// ---------------------------------------------------------------- listings and applications

describe("loadLiveListings", () => {
  it("keeps open, not-yet-closed listings and drops anything else RLS may have let through (own, applied-to)", async () => {
    const { client, calls } = fakeClient({
      listings: {
        data: [
          listing({ id: "live" }),
          listing({ id: "closed", status: "closed" }),
          listing({ id: "past", closes_at: "2026-11-01" }),
          listing({ id: "today", closes_at: "2026-11-28" }),
          { id: "broken" },
        ],
      },
    });
    const out = await loadLiveListings(client, 40, NOW);
    expect(out.map((l) => l.id).sort()).toEqual(["live", "today"]);
    expect(calls).toContainEqual({ table: "listings", method: "eq", args: ["status", "open"] });
  });

  it("returns [] when the listings table is missing", async () => {
    expect(await loadLiveListings(fakeClient({ listings: { error: { code: "PGRST205" } } }).client)).toEqual([]);
  });
});

describe("loadAppliedListingIds", () => {
  it("counts applied listings but not withdrawn ones, for this user only", async () => {
    const { client, calls } = fakeClient({ applications: { data: [{ listing_id: "x", status: "applied" }, { listing_id: "y", status: "withdrawn" }] } });
    expect([...(await loadAppliedListingIds(client, "user-1"))]).toEqual(["x"]);
    expect(calls).toContainEqual({ table: "applications", method: "eq", args: ["applicant_id", "user-1"] });
  });

  it("is empty when the read fails", async () => {
    expect((await loadAppliedListingIds(fakeClient({ applications: { error: { code: "PGRST205" } } }).client, "u")).size).toBe(0);
  });
});

// ---------------------------------------------------------------- requirements and cached profiles

describe("skillsToRequirements", () => {
  it("normalizes, de-duplicates, caps at 12 and sets the level's minimum", () => {
    const reqs = skillsToRequirements(["ReactJS", "react", " Git ", "", "JS"], "intern");
    expect(reqs.map((r) => r.skill)).toEqual(["react", "git", "javascript"]);
    expect(reqs[0].label).toBe("ReactJS");
    expect(reqs.every((r) => r.minLevel === LISTING_MIN_LEVEL.intern && r.weight === 2)).toBe(true);
    expect(skillsToRequirements(Array.from({ length: 30 }, (_, i) => `skill ${i}`), "junior")).toHaveLength(12);
  });

  it("employer text that names an Object.prototype member ('constructor', '__proto__') never becomes a requirement and cannot crash the ranking", () => {
    // normalizeSkill lowercases first, so "toString" becomes the harmless string "tostring"; "constructor" and "__proto__" are the ones that come back as a function / an object
    const nasty = ["Git", "constructor", "__proto__", "Constructor", "CONSTRUCTOR", "Docker"];
    const reqs = skillsToRequirements(nasty, "intern");
    expect(reqs.map((r) => r.skill)).toEqual(["git", "docker"]);
    expect(reqs.every((r) => typeof r.skill === "string" && typeof r.label === "string")).toBe(true);

    // through the whole path: profile -> scoring -> gaps for certificates (the sort compares skills when weights tie)
    for (const skills of [["Git", "constructor"], ["Git", "__proto__"], ["Git", "Docker", "constructor"], ["Git", "Docker", "__proto__"], nasty]) {
      const l = listing({ id: "evil", skills });
      const items = scorePositions({ listings: [l], profiles: profilesFor([l]), levels: levels({ python: 60 }), chapters: [] });
      expect(items).toHaveLength(1);
      expect(() => topGaps(items)).not.toThrow();
      expect(topGaps(items).map((g) => g.skill).sort()).toEqual(skills.includes("Docker") ? ["docker", "git"] : ["git"]);
    }
  });

  it("topGaps copes with a gap whose skill is not a string and still sorts the rest (defence in depth)", () => {
    const l = listing({ id: "x", skills: ["Git", "Docker"] });
    const [item] = scorePositions({ listings: [l], profiles: profilesFor([l]), levels: levels({ python: 60 }), chapters: [] });
    const broken = { ...item, compat: { ...item.compat, gaps: [{ skill: (() => 0) as never, label: "fn", have: 0, need: 50, weight: 2 }, ...item.compat.gaps] } };
    expect(topGaps([broken]).map((g) => g.skill)).toEqual(["docker", "git"]);
  });

  it("uses the extractor's own scale, and a minimum that real evidence can reach (LinkedIn 50 meets an intern or junior skill)", () => {
    expect(LISTING_MIN_LEVEL).toEqual({ intern: defaultMinLevel("intern"), junior: defaultMinLevel("junior"), mid: defaultMinLevel("mid"), senior: defaultMinLevel("senior") });
    expect(LISTING_MIN_LEVEL.intern).toBeLessThanOrEqual(EVIDENCE_LEVEL.linkedin);
    expect(LISTING_MIN_LEVEL.junior).toBeLessThanOrEqual(EVIDENCE_LEVEL.linkedin);
  });
});

describe("sanitizeRequirements", () => {
  it("uses the extractor's own cleaner: junk dropped, skills normalized, weight 1-3, minLevel 1-100, the more important duplicate wins", () => {
    const out = sanitizeRequirements([
      { skill: "ReactJS", label: "React", weight: 3, minLevel: 70 },
      { skill: "react", label: "dup", weight: 1, minLevel: 10 },
      { skill: "", label: "" },
      null,
      "text",
      { skill: "Docker", weight: 9, minLevel: 500 },
      { skill: "Python", weight: 2, minLevel: -5 },
      { skill: "SQL", weight: 2, minLevel: "high" },
    ]);
    expect(out.map((r) => [r.skill, r.weight, r.minLevel])).toEqual([
      ["react", 3, 70],
      ["docker", 3, 100],
      ["python", 2, 1],
      ["sql", 2, 50], // no usable level: the level's default
    ]);
    expect(sanitizeRequirements("nope")).toEqual([]);
    expect(sanitizeRequirements(undefined)).toEqual([]);
  });

  it("a requirement named like an Object.prototype member (from the model or a saved job_profiles row) is dropped, not kept as a function", () => {
    const out = sanitizeRequirements([
      { skill: "constructor", label: "constructor", weight: 3, minLevel: 50 },
      { skill: "__proto__", weight: 3 },
      { skill: "Git", weight: 2, minLevel: 50 },
    ]);
    expect(out.map((r) => r.skill)).toEqual(["git"]);
    const cached = parseCachedProfile({ id: "jp", source: "listing", title: "T", company: null, city: null, url: "/internships/x", level: "intern", requirements: [{ skill: "constructor", weight: 3 }, { skill: "Git", weight: 2 }] });
    expect(cached!.requirements.map((r) => r.skill)).toEqual(["git"]);
  });
});

describe("parseCachedProfile / isCachedFresh", () => {
  const row = { id: "jp-1", source: "listing", title: "Frontend intern", company: "Example Ltd", city: "София", url: "/internships/a", level: "intern", requirements: [{ skill: "react", label: "React", weight: 2, minLevel: 35 }] };

  it("reads a job_profiles row tolerantly and refuses rows that are not ours", () => {
    expect(parseCachedProfile(row)?.requirements).toHaveLength(1);
    expect(parseCachedProfile({ ...row, source: "role" })).toBeNull();
    expect(parseCachedProfile({ ...row, level: "wizard" })).toBeNull();
    expect(parseCachedProfile({ ...row, id: undefined })).toBeNull();
    expect(parseCachedProfile(null)).toBeNull();
  });

  it("is stale when the title or level changed or the listing names a skill the profile lacks", () => {
    const cached = parseCachedProfile(row)!;
    expect(isCachedFresh(cached, { title: "Frontend intern", kind: "internship", skills: ["React"] })).toBe(true);
    expect(isCachedFresh(cached, { title: "Frontend intern ", kind: "internship", skills: ["react"] })).toBe(true);
    expect(isCachedFresh(cached, { title: "Backend intern", kind: "internship", skills: ["React"] })).toBe(false);
    expect(isCachedFresh(cached, { title: "Frontend intern", kind: "job", skills: ["React"] })).toBe(false);
    expect(isCachedFresh(cached, { title: "Frontend intern", kind: "internship", skills: ["React", "Vue"] })).toBe(false);
  });
});

describe("what is saved can be read back and is still fresh (through the real saver's pure cleaners)", () => {
  const UUID = "0b9c8f64-6a4c-4d57-9a0c-5f3f1e2a7c11";

  /** listing -> profile -> what job_profiles keeps (cleanJobProfileInput) -> the row read back (jobProfileFromRow) -> our parser */
  function roundTrip(l: Listing, requirements = skillsToRequirements(l.skills, listingLevel(l.kind))): JobProfile {
    const clean = cleanJobProfileInput(listingToJobProfile(l, requirements));
    expect(clean).not.toBeNull(); // a relative url like /internships/<id> and source "listing" are accepted
    const row = jobProfileFromRow({ id: UUID, ...clean });
    expect(row).not.toBeNull();
    const parsed = parseCachedProfile(row);
    expect(parsed).not.toBeNull();
    return parsed!;
  }

  it("keeps the relative url key, the listing source, the level and every requirement", () => {
    const l = listing({ id: "a1", title: "Frontend intern", skills: ["React", "Git", "Figma"] });
    const saved = roundTrip(l);
    expect(saved).toMatchObject({ id: UUID, source: "listing", url: "/internships/a1", level: "intern" });
    expect(saved.requirements.map((r) => r.skill).sort()).toEqual(["figma", "git", "react"]);
    expect(isCachedFresh(saved, l)).toBe(true);
  });

  it("stays fresh for untidy listings: double spaces in the title, odd skill text, duplicates, 12+ skills, a skill that is too long or only punctuation", () => {
    const skills = ["  React   ", "react", "ReactJS", "node js", "C#", "!!!", "x".repeat(80), ...Array.from({ length: 20 }, (_, i) => `Skill ${i}`)];
    const l = listing({ id: "a2", title: "  Junior   frontend\u200b developer ", kind: "job", skills });
    const reqs = skillsToRequirements(skills, "junior");
    expect(reqs.length).toBe(12);
    expect(reqs.some((r) => r.label.includes("!!!"))).toBe(false);
    expect(reqs.some((r) => r.skill.length > 40)).toBe(false);
    const saved = roundTrip(l, reqs);
    expect(saved.requirements.map((r) => r.skill).sort()).toEqual(reqs.map((r) => r.skill).sort()); // nothing lost or invented
    expect(isCachedFresh(saved, l)).toBe(true);
  });

  it("a profile extended with the extractor's skills (other weights) is still fresh", () => {
    const l = listing({ id: "a3", title: "Data intern", skills: ["SQL", "Excel"] });
    const merged: Requirement[] = [
      { skill: k("sql"), label: "SQL", weight: 3, minLevel: 60 },
      { skill: k("excel"), label: "Excel", weight: 2, minLevel: 40 },
      { skill: k("python"), label: "Python", weight: 1, minLevel: 30 },
    ];
    const saved = roundTrip(l, merged);
    expect(saved.requirements.find((r) => r.skill === "sql")).toMatchObject({ weight: 3, minLevel: 60 });
    expect(saved.requirements.map((r) => r.skill)).toContain("python");
    expect(isCachedFresh(saved, l)).toBe(true);
  });

  it("goes stale when the listing's title or skills really change", () => {
    const l = listing({ id: "a4", title: "Data intern", skills: ["SQL"] });
    const saved = roundTrip(l);
    expect(isCachedFresh(saved, { ...l, title: "Data analyst intern" })).toBe(false);
    expect(isCachedFresh(saved, { ...l, skills: ["SQL", "Tableau"] })).toBe(false);
  });
});

describe("loadCachedProfiles", () => {
  const row = { id: "jp-a", source: "listing", title: "Frontend intern", company: null, city: null, url: "/internships/a", level: "intern", requirements: [] };

  it("is not ready when job_profiles does not exist yet (so no AI and no saving)", async () => {
    const r = await loadCachedProfiles(fakeClient({ job_profiles: { error: { code: "PGRST205" } } }).client, [A]);
    expect(r.ready).toBe(false);
    expect(r.profiles.size).toBe(0);
  });

  it("maps a saved profile back to its listing by the url key, and ignores other urls", async () => {
    const { client, calls } = fakeClient({ job_profiles: { data: [row, { ...row, id: "jp-z", url: "/internships/zzz" }] } });
    const r = await loadCachedProfiles(client, [A, B]);
    expect(r.ready).toBe(true);
    expect([...r.profiles.keys()]).toEqual(["a"]);
    expect(r.profiles.get("a")?.id).toBe("jp-a");
    expect(calls).toContainEqual({ table: "job_profiles", method: "in", args: ["url", ["/internships/a", "/internships/b"]] });
  });
});

// ---------------------------------------------------------------- a profile for every listing (AI cost control)

describe("resolveListingProfiles", () => {
  const DOCKER: Requirement = { skill: k("docker"), label: "Docker", weight: 1, minLevel: 30 };
  const answer = (requirements: Requirement[], over: Partial<Extraction> = {}): Extraction => ({ requirements, usedModel: true, blocked: false, ...over });
  const extractFn = (impl: (input: { title: string; description: string | null; level: string }) => Promise<Extraction> = async () => answer([DOCKER])) =>
    vi.fn(impl) as unknown as ExtractFn & ReturnType<typeof vi.fn>;
  const saveFn = (): SaveFn & ReturnType<typeof vi.fn> => vi.fn(async (p: Omit<JobProfile, "id">) => ({ id: `saved-${p.url}`, ...p })) as never;
  const ready = { ready: true, profiles: new Map<string, JobProfile>() };
  /** listings with their own skills (no model needed) and listings without any (the model has to read the text) */
  const withSkills = (n: number, prefix = "p") => Array.from({ length: n }, (_, i) => listing({ id: `${prefix}${i + 1}`, skills: ["React"] }));
  const noSkills = (n: number, prefix = "n") => Array.from({ length: n }, (_, i) => listing({ id: `${prefix}${i + 1}`, skills: [], description: `Looking for a helper, case ${prefix}${i + 1}` }));
  const calledTitles = (fn: ExtractFn) => (fn as unknown as ReturnType<typeof vi.fn>).mock.calls.map((c) => (c[0] as { title: string }).title);

  it("makes ZERO AI calls and saves nothing while the saved-profile table is not ready", async () => {
    const extract = extractFn();
    const save = saveFn();
    const out = await resolveListingProfiles([...withSkills(3), ...noSkills(2)], { ready: false, profiles: new Map() }, { extract, save });
    expect(extract).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(out.size).toBe(5);
    expect(out.get("p1")!.requirements.map((r) => r.skill)).toEqual(["react"]); // from the listing's own skills
  });

  it("without save/extract (the internships row) nothing is called or written", async () => {
    const out = await resolveListingProfiles([...withSkills(3), ...noSkills(2)], ready, {});
    expect(out.size).toBe(5);
  });

  it("a listing with its own skills needs no model: the extractor is never asked, the profile is saved from its skills", async () => {
    const extract = extractFn();
    const save = saveFn();
    const out = await resolveListingProfiles(withSkills(5), ready, { extract, save });
    expect(extract).not.toHaveBeenCalled();
    expect(save).toHaveBeenCalledTimes(5);
    expect(out.get("p1")!.id).toBe("saved-/internships/p1");
    expect(out.get("p1")!.requirements.map((r) => r.skill)).toEqual(["react"]);
  });

  it("writes at most maxSaves profiles per view; the rest are built in memory from their skills", async () => {
    const save = saveFn();
    const out = await resolveListingProfiles(withSkills(15), ready, { save, maxSaves: 12 });
    expect(save).toHaveBeenCalledTimes(12);
    expect(out.size).toBe(15);
    expect(out.get("p15")!.id).toBe("/internships/p15"); // not saved this time
    expect(out.get("p15")!.requirements.map((r) => r.skill)).toEqual(["react"]);
  });

  it("asks the model about at most 3 listings without skills per view (the budget counts MODEL CALLS), and saves what it finds", async () => {
    const extract = extractFn();
    const save = saveFn();
    const out = await resolveListingProfiles(noSkills(5), ready, { extract, save });
    expect(extract).toHaveBeenCalledTimes(3);
    expect(save).toHaveBeenCalledTimes(3);
    const saved = save.mock.calls.map((c) => c[0] as Omit<JobProfile, "id">);
    expect(saved.every((p) => p.source === "listing" && p.url?.startsWith("/internships/"))).toBe(true);
    expect(out.get("n1")!.id).toBe("saved-/internships/n1");
    expect(out.get("n1")!.requirements.map((r) => r.skill)).toEqual(["docker"]);
    expect(out.get("n5")!.id).toBe("/internships/n5"); // not asked this time
    expect(out.get("n5")!.requirements).toEqual([]);
  });

  it("an answer that cost nothing (saved earlier, even 'found nothing') does NOT use the budget: a stuck listing cannot starve the ones behind it", async () => {
    const stuck = noSkills(3, "stuck");
    const good = noSkills(3, "good");
    const extract = extractFn(async (input) => (input.title.startsWith("Role stuck") ? answer([], { usedModel: false }) : answer([DOCKER])));
    const save = saveFn();
    const out = await resolveListingProfiles([...stuck, ...good], ready, { extract, save });
    expect(extract).toHaveBeenCalledTimes(6);
    expect(save).toHaveBeenCalledTimes(3); // all three good ones, although three stuck listings are in front of them
    for (const id of ["good1", "good2", "good3"]) expect(out.get(id)!.id).toBe(`saved-/internships/${id}`);
    for (const id of ["stuck1", "stuck2", "stuck3"]) expect(out.get(id)!.requirements).toEqual([]);
  });

  it("stops asking as soon as the extractor says it is blocked (quota used up, model just silent): no 30 refused calls", async () => {
    const extract = extractFn(async () => answer([], { usedModel: false, blocked: true }));
    const save = saveFn();
    await resolveListingProfiles(noSkills(30), ready, { extract, save });
    expect(extract).toHaveBeenCalledTimes(3); // one wave (at most the budget), then it stops
    expect(save).not.toHaveBeenCalled();
  });

  it("uses a fresh saved profile without any call, and rebuilds a stale one from its skills", async () => {
    const extract = extractFn();
    const save = saveFn();
    const fresh = { id: "jp-a", ...listingToJobProfile(A, skillsToRequirements(A.skills, "intern")) };
    const stale = { id: "jp-b", ...listingToJobProfile({ ...B, title: "Old title" }, skillsToRequirements(B.skills, "intern")) };
    const out = await resolveListingProfiles([A, B], { ready: true, profiles: new Map([["a", fresh], ["b", stale]]) }, { extract, save });
    expect(out.get("a")).toBe(fresh);
    expect(extract).not.toHaveBeenCalled();
    expect(save).toHaveBeenCalledTimes(1);
    expect(out.get("b")!.title).toBe("Design intern");
  });

  it("a failing saver never breaks it: the profile built from the skills is used", async () => {
    const save = vi.fn(async () => { throw new Error("db down"); }) as unknown as SaveFn;
    const out = await resolveListingProfiles([A], ready, { save });
    expect(out.get("a")!.requirements.map((r) => r.skill)).toEqual(["react", "git"]);
  });

  it("a failing extractor never breaks it, leaves the listing without requirements, and still counts against the budget (a broken one cannot loop)", async () => {
    const extract = vi.fn(async () => { throw new Error("ai down"); }) as unknown as ExtractFn;
    const save = saveFn();
    const out = await resolveListingProfiles(noSkills(10), ready, { extract, save });
    expect(extract).toHaveBeenCalledTimes(3);
    expect(save).not.toHaveBeenCalled();
    expect(out.get("n1")!.requirements).toEqual([]);
  });

  it("a listing the model read and found nothing for is not saved (no empty profile is cached) and has no requirements", async () => {
    const extract = extractFn(async () => answer([]));
    const save = saveFn();
    const out = await resolveListingProfiles([D], ready, { extract, save });
    expect(save).not.toHaveBeenCalled();
    expect(out.get("d")!.requirements).toEqual([]);
  });

  it("caps what is sent to the extractor, and cleans what comes back", async () => {
    const long = listing({ id: "long", description: "x".repeat(10_000), skills: [] });
    const extract = extractFn(async () => answer([{ skill: "Docker", label: "Docker", weight: 9, minLevel: 999 }, { skill: "" }, { skill: "constructor" }] as unknown as Requirement[]));
    const save = saveFn();
    const out = await resolveListingProfiles([long], ready, { extract, save });
    const input = (extract as ReturnType<typeof vi.fn>).mock.calls[0][0] as { description: string };
    expect(input.description.length).toBe(3000);
    expect(out.get("long")!.requirements).toEqual([{ skill: "docker", label: "Docker", weight: 3, minLevel: 100 }]);
  });

  it("a listing whose only skills are unusable ('!!!') counts as having no skills: the model reads its text", async () => {
    const odd = listing({ id: "odd", skills: ["!!!", "???"], description: "We need someone who knows docker well" });
    const extract = extractFn();
    const save = saveFn();
    await resolveListingProfiles([odd], ready, { extract, save });
    expect(calledTitles(extract)).toEqual(["Role odd"]);
    expect(save).toHaveBeenCalledTimes(1);
  });
});

describe("isModelQuiet (the model was just silent for several listings in a row)", () => {
  const now = Date.parse("2026-11-28T10:00:00Z");
  it("is quiet for 30 minutes after the saved time, and not before or after", () => {
    expect(MODEL_QUIET_AFTER).toBe(3);
    expect(isModelQuiet({ at: now - 60_000 }, now)).toBe(true);
    expect(isModelQuiet({ at: now - MODEL_QUIET_MS + 1000 }, now)).toBe(true);
    expect(isModelQuiet({ at: now - MODEL_QUIET_MS }, now)).toBe(false);
  });
  it("reads any saved value tolerantly: nothing, junk or a time far in the future is not quiet", () => {
    for (const junk of [null, undefined, "x", 5, {}, { at: "yesterday" }, { at: Number.NaN }, { at: now + 3_600_000 }, []]) expect(isModelQuiet(junk, now)).toBe(false);
  });
});

// ---------------------------------------------------------------- who may see it

describe("mayShowFor", () => {
  it("only the signed-in user themselves, never an employer, never a forged user id", () => {
    expect(mayShowFor({ userId: "u1", authUserId: "u1", role: "youth" })).toBe(true);
    expect(mayShowFor({ userId: "u1", authUserId: "u1", role: "experienced" })).toBe(true);
    expect(mayShowFor({ userId: "u1", authUserId: "u1", role: "employer" })).toBe(false);
    expect(mayShowFor({ userId: "u2", authUserId: "u1", role: "youth" })).toBe(false); // forged prop
    expect(mayShowFor({ userId: "u1", authUserId: null, role: "youth" })).toBe(false);
    expect(mayShowFor({ userId: "u1", authUserId: "u1", role: null })).toBe(false);
  });
});

// ---------------------------------------------------------------- the section (wiring, with everything around it mocked)

type SectionChild = { type: (props: unknown) => Promise<{ props: { children: { props: { items: { listing: { id: string } }[] } }[] } } | null>; props: unknown };

describe("PositionsSection", () => {
  const youth = { supabase: null as unknown, user: { id: "user-1" }, profile: { role: "youth" } };

  function community(extra: Record<string, Reply> = {}, listings: Listing[] = [A, B, C, D]) {
    return fakeClient({
      listings: { data: listings },
      applications: { data: [] },
      paths: { data: { id: "path-1" } },
      path_chapters: { data: [{ id: "ch1", position: 0, level: "intern", title: "To your first internship" }] },
      path_steps: { data: [{ chapter_id: "ch1", done: true }] },
      chapter_interviews: { error: { code: "42P01" } },
      job_profiles: { data: [] },
      ...extra,
    });
  }

  async function render(variant: "career" | "internships", userId = "user-1") {
    const element = PositionsSection({ userId, variant }) as { props: { children: SectionChild } } | null;
    if (!element) return null;
    const child = element.props.children;
    return child.type(child.props);
  }

  const ids = (out: Awaited<ReturnType<typeof render>>) => out!.props.children.map((list) => list.props.items.map((i) => i.listing.id));

  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
    m.cache.clear();
    vi.stubEnv("FEATURE_V3", "1");
    m.loadSkillLevels.mockResolvedValue(MY_LEVELS);
    m.extractRequirements.mockResolvedValue([]);
    m.saveJobProfile.mockResolvedValue(null);
    m.takeAiQuota.mockResolvedValue({ ok: true });
    m.readAiCache.mockImplementation(async (_s: unknown, _u: unknown, key: string) => (m.cache.has(key) ? m.cache.get(key) : null));
    m.writeAiCache.mockImplementation(async (_s: unknown, _u: unknown, key: string, payload: unknown) => {
      m.cache.set(key, payload);
    });
  });

  it("renders nothing when the flag is off, and reads nothing", () => {
    vi.stubEnv("FEATURE_V3", "");
    expect(PositionsSection({ userId: "user-1" })).toBeNull();
    expect(m.getOptionalUser).not.toHaveBeenCalled();
  });

  it("renders nothing for a forged userId or an employer, and loads no data", async () => {
    const { client, calls } = community();
    m.getOptionalUser.mockResolvedValue({ ...youth, supabase: client });
    expect(await render("career", "someone-else")).toBeNull();
    m.getOptionalUser.mockResolvedValue({ supabase: client, user: { id: "emp-1" }, profile: { role: "employer" } });
    expect(await render("career", "emp-1")).toBeNull();
    m.getOptionalUser.mockResolvedValue({ supabase: client, user: null, profile: null });
    expect(await render("career")).toBeNull();
    expect(calls).toEqual([]);
  });

  it("the internships row: apply-now first, never calls the AI, never writes, and does not repeat a listing", async () => {
    const { client } = community();
    m.getOptionalUser.mockResolvedValue({ ...youth, supabase: client });
    const [applyNow, recommended] = ids(await render("internships"));
    expect(applyNow).toEqual(["a"]); // chapter 1 (intern) is done and the internship matches 100%
    expect(recommended.sort()).toEqual(["b", "c"]);
    expect(m.extractRequirements).not.toHaveBeenCalled();
    expect(m.saveJobProfile).not.toHaveBeenCalled();
    expect(m.takeAiQuota).not.toHaveBeenCalled();
    expect(m.writeAiCache).not.toHaveBeenCalled();
  });

  // DEN-4 "done when" through the real loader: finishing the steps only OPENS the interview, the pass is what moves a listing into the apply-now row
  it("with the interview table in place, finished steps and NO passed interview: nothing is in 'you can probably apply now'", async () => {
    for (const interviews of [{ data: [] }, { data: [{ chapter_id: "other-chapter" }] }]) {
      const { client } = community({ chapter_interviews: interviews });
      m.getOptionalUser.mockResolvedValue({ ...youth, supabase: client });
      const out = await render("internships");
      const [applyNow, recommended] = ids(out);
      expect(applyNow ?? []).toEqual([]);
      expect([...(recommended ?? [])].sort()).toEqual(["a", "b", "c"]); // still recommended
    }
  });

  it("with the interview table in place, a PASSED interview for the chapter moves the matching internship into the apply-now row", async () => {
    const { client } = community({ chapter_interviews: { data: [{ chapter_id: "ch1" }] } });
    m.getOptionalUser.mockResolvedValue({ ...youth, supabase: client });
    const [applyNow] = ids(await render("internships"));
    expect(applyNow).toEqual(["a"]);
  });

  it("with the interview read failing in an unexpected way, nothing is 'apply now' (it is a positive claim)", async () => {
    const { client } = community({ chapter_interviews: { error: { code: "XX000" } } });
    m.getOptionalUser.mockResolvedValue({ ...youth, supabase: client });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const out = await render("internships");
    spy.mockRestore();
    expect(ids(out)[0] ?? []).toEqual([]);
  });

  it("the career view saves profiles for listings that have none (cached under the url key); listings with their own skills never reach the extractor", async () => {
    const { client } = community();
    m.getOptionalUser.mockResolvedValue({ ...youth, supabase: client });
    const out = await render("career");
    expect(out).not.toBeNull();
    expect(m.saveJobProfile).toHaveBeenCalledTimes(3); // a, b and c are saved from their own skills; D yields nothing
    const urls = m.saveJobProfile.mock.calls.map((c) => (c[0] as { url: string }).url).sort();
    expect(urls).toEqual(["/internships/a", "/internships/b", "/internships/c"]);
    // only the listing WITHOUT skills is read by the extractor
    const inputs = m.extractRequirements.mock.calls.map((c) => c[0] as { title: string; techStack: string[]; lang: string; guard: unknown });
    expect(inputs.map((i) => i.title)).toEqual(["No skills listed"]);
    expect(inputs.every((i) => i.techStack.length === 0 && i.lang === "en" && typeof i.guard === "function")).toBe(true);
    expect(m.takeAiQuota).not.toHaveBeenCalled(); // the mock never asked guard, so no model call was made
  });

  /** like the real extractor: it asks `guard` just before it would call the model; the model's answer is `modelSays` */
  function extractorWith(modelSays: (input: { title: string }) => unknown[]) {
    m.extractRequirements.mockImplementation(async (input: { title: string; guard?: () => Promise<boolean> }) => {
      const allowed = input.guard ? await input.guard() : true;
      return allowed ? modelSays(input) : [];
    });
  }
  const REACT = { skill: "react", label: "React", weight: 3, minLevel: 40 };
  const only = (...listings: Listing[]) => community({}, listings);

  it("a listing WITHOUT skills is read by the AI only after the quota is taken (route name of at most 20 characters), and not at all when the quota is used up", async () => {
    extractorWith(() => [REACT]);
    m.getOptionalUser.mockResolvedValue({ ...youth, supabase: only(D).client });
    await render("career");
    expect(m.takeAiQuota).toHaveBeenCalledTimes(1);
    const route = m.takeAiQuota.mock.calls[0][2] as string;
    expect(route).toBe("pos_extract");
    expect(route.length).toBeLessThanOrEqual(20);
    expect(m.writeAiCache).toHaveBeenCalledTimes(1); // the answer is kept for 6 hours
    expect((m.saveJobProfile.mock.calls[0][0] as { requirements: { skill: string }[] }).requirements.map((r) => r.skill)).toEqual(["react"]);

    vi.clearAllMocks();
    m.cache.clear();
    m.loadSkillLevels.mockResolvedValue(MY_LEVELS);
    m.saveJobProfile.mockResolvedValue(null);
    m.takeAiQuota.mockResolvedValue({ ok: false, message: "limit" });
    m.readAiCache.mockImplementation(async (_s: unknown, _u: unknown, key: string) => (m.cache.has(key) ? m.cache.get(key) : null));
    m.writeAiCache.mockImplementation(async (_s: unknown, _u: unknown, key: string, payload: unknown) => {
      m.cache.set(key, payload);
    });
    extractorWith(() => [REACT]);
    m.getOptionalUser.mockResolvedValue({ ...youth, supabase: only(D).client });
    await render("career");
    expect(m.takeAiQuota).toHaveBeenCalledTimes(1); // asked, refused: the model was not called
    expect(m.saveJobProfile).not.toHaveBeenCalled(); // nothing to compare against, so nothing is saved
    expect(m.writeAiCache).not.toHaveBeenCalled(); // a refused quota is not "the model found nothing": nothing is remembered
  });

  it("a saved AI answer (6 h) is used without quota or a new call", async () => {
    m.getOptionalUser.mockResolvedValue({ ...youth, supabase: only(D).client });
    m.cache.set(JSON.stringify(["pos-req-v2", "No skills listed", "intern", null]), [REACT]);
    await render("career");
    expect(m.takeAiQuota).not.toHaveBeenCalled();
    expect(m.extractRequirements).not.toHaveBeenCalled();
    expect((m.saveJobProfile.mock.calls[0][0] as { requirements: { skill: string }[] }).requirements.map((r) => r.skill)).toEqual(["react"]);
  });

  // ---- the AI is not retried on every view (it shares ONE hourly quota of 20 with the tutor, the mentor and the cover letters)

  it("a listing the model found nothing for is remembered: the next views make NO new model call for it (and it does not hold up the others)", async () => {
    const stuck = listing({ id: "stuck", title: "Stuck", description: "Great team, great vibes" });
    const good = listing({ id: "good", title: "Good", description: "Please know React" });
    extractorWith((input) => (input.title === "Stuck" ? [] : [REACT]));
    m.getOptionalUser.mockResolvedValue({ ...youth, supabase: only(stuck, good).client });

    await render("career"); // view 1: both asked, one found nothing
    expect(m.takeAiQuota).toHaveBeenCalledTimes(2);
    m.takeAiQuota.mockClear();
    m.extractRequirements.mockClear();

    for (let view = 2; view <= 4; view += 1) {
      await render("career");
      expect(m.takeAiQuota, `view ${view}`).not.toHaveBeenCalled();
    }
    expect(m.extractRequirements).not.toHaveBeenCalled(); // stuck: remembered as empty; good: its answer was kept
  });

  it("the reviewer's case: 5 listings the model keeps answering nothing for, over 3 views: after the first failure there are 0 new model calls", async () => {
    const five = ["a1", "a2", "a3", "a4", "a5"].map((id) => listing({ id, title: `Role ${id}`, description: `Some text ${id}` }));
    extractorWith(() => []); // the model is down or has nothing
    m.getOptionalUser.mockResolvedValue({ ...youth, supabase: only(...five).client });

    await render("career"); // view 1 spends the whole budget (3), all empty: the model is marked quiet
    expect(m.takeAiQuota).toHaveBeenCalledTimes(3);
    expect(m.cache.get(JSON.stringify(["pos-model-quiet-v1"]))).toEqual({ at: expect.any(Number) });
    const callsAfterFirst = m.takeAiQuota.mock.calls.length;

    await render("career");
    await render("career");
    expect(m.takeAiQuota.mock.calls.length).toBe(callsAfterFirst); // views 2 and 3: not one more unit of quota
  });

  it("when the quiet time has passed the model is asked again, and the listings that were already remembered as empty are skipped for free", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-11-28T10:00:00Z"));
      const five = ["a1", "a2", "a3", "a4", "a5"].map((id) => listing({ id, title: `Role ${id}`, description: `Some text ${id}` }));
      extractorWith((input) => (["Role a4", "Role a5"].includes(input.title) ? [REACT] : []));
      m.getOptionalUser.mockResolvedValue({ ...youth, supabase: only(...five).client });
      await render("career"); // a1..a3 asked, all empty -> quiet
      expect(m.takeAiQuota).toHaveBeenCalledTimes(3);
      await render("career"); // quiet: the model is not asked
      expect(m.takeAiQuota).toHaveBeenCalledTimes(3);
      vi.setSystemTime(new Date("2026-11-28T10:00:00Z").getTime() + MODEL_QUIET_MS + 1000);
      await render("career"); // a1..a3 remembered as empty (free); a4 and a5 are now asked
      expect(m.takeAiQuota).toHaveBeenCalledTimes(5);
    } finally {
      vi.useRealTimers();
    }
  });

  it("one stuck listing alone does not silence the model for the others", async () => {
    const stuck = listing({ id: "stuck", title: "Stuck", description: "Great team" });
    const good1 = listing({ id: "g1", title: "Good one", description: "Please know React" });
    const good2 = listing({ id: "g2", title: "Good two", description: "Please know React too" });
    extractorWith((input) => (input.title === "Stuck" ? [] : [REACT]));
    m.getOptionalUser.mockResolvedValue({ ...youth, supabase: only(stuck, good1, good2).client });
    await render("career");
    expect(m.cache.has(JSON.stringify(["pos-model-quiet-v1"]))).toBe(false);
    expect(m.saveJobProfile).toHaveBeenCalledTimes(2);
  });

  it("a failing cache read or write never blanks the section", async () => {
    m.getOptionalUser.mockResolvedValue({ ...youth, supabase: community().client });
    m.readAiCache.mockRejectedValue(new Error("cache down"));
    m.writeAiCache.mockRejectedValue(new Error("cache down"));
    extractorWith(() => [REACT]);
    const out = await render("career");
    expect(out).not.toBeNull();
  });

  it("with no evidence at all (no skill levels) it renders nothing", async () => {
    const { client } = community();
    m.getOptionalUser.mockResolvedValue({ ...youth, supabase: client });
    m.loadSkillLevels.mockResolvedValue(new Map());
    expect(await render("internships")).toBeNull();
  });

  it("a failure anywhere renders nothing instead of breaking the public board page", async () => {
    m.getOptionalUser.mockRejectedValue(new Error("db down"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await render("internships")).toBeNull();
    spy.mockRestore();
  });
});

// ---------------------------------------------------------------- the position row (one match pill, a safe link to the listing)

describe("PositionRow", () => {
  it("renders ONE match pill (one element, not a hidden twin), links the whole row to the listing, and shows what is still to learn", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { PositionRow } = await import("@/components/career/position-card");
    const { careerEn } = await import("@/lib/i18n/career");
    const { en } = await import("@/lib/i18n/dictionaries");
    const [item] = scorePositions({ listings: [B], profiles: profilesFor([B]), levels: MY_LEVELS, chapters: [] });
    const html = renderToStaticMarkup(PositionRow({ item, t: en, c: careerEn }));
    expect(html.match(/50% match/g)).toHaveLength(1);
    expect(html).toContain('href="/internships/b"');
    expect(html).toContain("Still to learn: Figma");
    expect(html).not.toMatch(/[\s"](sm:)?hidden[\s"]/); // no pill hidden by CSS (aria-hidden on the logo is fine)
    const compact = renderToStaticMarkup(PositionRow({ item, t: en, c: careerEn, compact: true }));
    expect(compact).not.toContain("Still to learn");
    expect(compact.match(/50% match/g)).toHaveLength(1);
  });
});


// ---------------------------------------------------------------- the board page keeps the row below the results (no layout jump)

describe("/internships", () => {
  it("renders the positions row AFTER the results section, so it streams in below the board and never pushes it down", async () => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync("src/app/internships/page.tsx", "utf8");
    const results = source.indexOf('aria-labelledby="results"');
    const row = source.indexOf("<PositionsSection");
    expect(results).toBeGreaterThan(-1);
    expect(row).toBeGreaterThan(results);
    expect(source.match(/<PositionsSection/g)).toHaveLength(1);
    expect(source).toMatch(/\{profile && <PositionsSection userId=\{profile\.id\} variant="internships" \/>\}/);
  });
});
