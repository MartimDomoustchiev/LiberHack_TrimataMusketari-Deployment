import { describe, expect, it } from "vitest";
import { MAX_KEYWORD_LENGTH, isUsableKeyword, normalizeKeyword } from "@/lib/jobs/keyword";
import {
  DEFAULT_MAX_RUNS_PER_DAY,
  HOUR_MS,
  REUSE_WINDOW_MS,
  USER_LINKS_PER_DAY,
  USER_SEARCHES_PER_DAY,
  countDistinctRuns,
  isReusable,
  maxRunsPerDay,
  pickReusable,
  planSearch,
  remainingRuns,
  reusedRunFields,
  searchesUsed,
  userMayImportLink,
  userMaySearch,
} from "@/lib/jobs/limits";
import type { RunRow } from "@/lib/jobs/types";

const NOW = Date.parse("2026-11-28T12:00:00.000Z");
const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString();

function doneRun(over: Partial<RunRow> = {}): RunRow {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    userId: "user-a",
    source: "dev_bg",
    keyword: "junior developer",
    url: null,
    apifyRunId: "run1",
    status: "done",
    resultIds: ["j1", "j2"],
    error: null,
    startedAt: iso(2 * HOUR_MS),
    finishedAt: iso(HOUR_MS),
    ...over,
  };
}
const query = { source: "dev_bg" as const, keyword: "junior developer", now: NOW };

describe("normalizeKeyword", () => {
  it("trims, lower-cases and collapses spaces, so the same search shares one cache key", () => {
    expect(normalizeKeyword("  Junior   DEVELOPER ")).toBe("junior developer");
    expect(normalizeKeyword("Junior\tDeveloper\n")).toBe("junior developer");
    expect(normalizeKeyword("ЮНИОР   Разработчик")).toBe("юниор разработчик");
  });

  it("removes control and zero-width characters and caps the length", () => {
    expect(normalizeKeyword("re​act\u0000 dev")).toBe("re act dev");
    expect(normalizeKeyword("x".repeat(500)).length).toBe(MAX_KEYWORD_LENGTH);
  });

  it("gives an empty string for anything that is not text", () => {
    expect(normalizeKeyword(undefined)).toBe("");
    expect(normalizeKeyword(42)).toBe("");
    expect(normalizeKeyword({ toString: () => "x" })).toBe("");
  });

  it("refuses a keyword with fewer than two letters or digits", () => {
    expect(isUsableKeyword("")).toBe(false);
    expect(isUsableKeyword("a")).toBe(false);
    expect(isUsableKeyword("..")).toBe(false);
    expect(isUsableKeyword("--")).toBe(false);
    expect(isUsableKeyword("c#")).toBe(true); // real searches on a developer board
    expect(isUsableKeyword("c++")).toBe(true);
    expect(isUsableKeyword(".net")).toBe(true);
    expect(isUsableKeyword("qa")).toBe(true);
    expect(isUsableKeyword("junior developer")).toBe(true);
  });
});

describe("maxRunsPerDay", () => {
  it("defaults to 200 and accepts a whole number, including 0 (Apify off)", () => {
    expect(maxRunsPerDay({})).toBe(DEFAULT_MAX_RUNS_PER_DAY);
    expect(DEFAULT_MAX_RUNS_PER_DAY).toBe(200);
    expect(maxRunsPerDay({ APIFY_MAX_RUNS_PER_DAY: "50" })).toBe(50);
    expect(maxRunsPerDay({ APIFY_MAX_RUNS_PER_DAY: " 0 " })).toBe(0);
  });

  it("falls back to the default for junk", () => {
    for (const bad of ["", "-5", "abc", "1e3", "12.5", "99999999999"]) {
      expect(maxRunsPerDay({ APIFY_MAX_RUNS_PER_DAY: bad })).toBe(DEFAULT_MAX_RUNS_PER_DAY);
    }
  });
});

describe("per-user limits", () => {
  it("counts a search once however many sites it had (rows of one search share one start time)", () => {
    const one = iso(HOUR_MS);
    expect(searchesUsed([one, one, one, one, one])).toBe(1);
    expect(searchesUsed([one, iso(2 * HOUR_MS)])).toBe(2);
    expect(searchesUsed(["not a date", one])).toBe(1);
  });

  it("allows 10 searches in 24 hours and refuses the 11th", () => {
    const times = (n: number) => Array.from({ length: n }, (_, i) => iso(i * 60_000 + 1));
    expect(USER_SEARCHES_PER_DAY).toBe(10);
    expect(userMaySearch(times(9))).toBe(true);
    expect(userMaySearch(times(10))).toBe(false);
    expect(userMaySearch(times(14))).toBe(false);
  });

  it("limits pasted links that really start a run", () => {
    expect(userMayImportLink(USER_LINKS_PER_DAY - 1)).toBe(true);
    expect(userMayImportLink(USER_LINKS_PER_DAY)).toBe(false);
  });
});

describe("global daily cap", () => {
  it("counts distinct Apify run ids: a reused row copies the id and must not count twice", () => {
    expect(countDistinctRuns(["a", "a", "a", "b", null, undefined, ""])).toBe(2);
    expect(countDistinctRuns([])).toBe(0);
  });

  it("never goes below zero", () => {
    expect(remainingRuns(200, 150)).toBe(50);
    expect(remainingRuns(200, 250)).toBe(0);
  });
});

describe("the 6 hour shared cache", () => {
  it("reuses a finished run for the same site and keyword inside 6 hours, and not after", () => {
    expect(isReusable(doneRun({ finishedAt: iso(HOUR_MS) }), query)).toBe(true);
    expect(isReusable(doneRun({ finishedAt: iso(REUSE_WINDOW_MS - 60_000) }), query)).toBe(true);
    expect(isReusable(doneRun({ finishedAt: iso(REUSE_WINDOW_MS + 60_000) }), query)).toBe(false);
    expect(isReusable(doneRun({ finishedAt: iso(REUSE_WINDOW_MS) }), query)).toBe(false);
  });

  it("never reuses a run that is running, failed, from another site or keyword, or without a finish time", () => {
    expect(isReusable(doneRun({ status: "running", finishedAt: null }), query)).toBe(false);
    expect(isReusable(doneRun({ status: "failed" }), query)).toBe(false);
    expect(isReusable(doneRun({ source: "jobtiger_bg" }), query)).toBe(false);
    expect(isReusable(doneRun({ keyword: "senior developer" }), query)).toBe(false);
    expect(isReusable(doneRun({ keyword: null, url: "https://dev.bg/x" }), query)).toBe(false);
    expect(isReusable(doneRun({ finishedAt: null }), query)).toBe(false);
    expect(isReusable(doneRun({ finishedAt: "garbage" }), query)).toBe(false);
  });

  it("picks the newest reusable run", () => {
    const older = doneRun({ id: "older", finishedAt: iso(3 * HOUR_MS) });
    const newer = doneRun({ id: "newer", finishedAt: iso(HOUR_MS) });
    const stale = doneRun({ id: "stale", finishedAt: iso(7 * HOUR_MS) });
    expect(pickReusable([older, stale, newer], query)?.id).toBe("newer");
    expect(pickReusable([stale], query)).toBeNull();
    expect(pickReusable([], query)).toBeNull();
  });

  it("copies the age of the DATA into a reused row, never 'now', so reuse can't keep results alive forever", () => {
    const original = doneRun({ finishedAt: iso(5 * HOUR_MS) });
    const fields = reusedRunFields(original);
    expect(fields.finishedAt).toBe(original.finishedAt);
    expect(fields.resultIds).toEqual(original.resultIds);
    expect(fields.resultIds).not.toBe(original.resultIds); // a copy
    expect(fields.apifyRunId).toBe("run1");
    expect(fields.status).toBe("done");
    // a row that copied a 5 h old run is only reusable for one more hour
    const copy = doneRun({ id: "copy", ...fields });
    expect(isReusable(copy, { ...query, now: NOW + 30 * 60_000 })).toBe(true);
    expect(isReusable(copy, { ...query, now: NOW + 90 * 60_000 })).toBe(false);
  });
});

describe("planSearch", () => {
  const sites = [{ id: "dev_bg" as const }, { id: "jobtiger_bg" as const }, { id: "linkedin_jobs" as const }];

  it("reuses where it can and starts the rest", () => {
    const plans = planSearch({ sources: sites, reusable: new Map([["dev_bg", doneRun()]]), usedRuns: 0, cap: 200 });
    expect(plans.map((p) => p.action)).toEqual(["reuse", "start", "start"]);
  });

  it("starts runs only while the daily cap has room, in site order, and skips the rest", () => {
    const plans = planSearch({ sources: sites, reusable: new Map(), usedRuns: 198, cap: 200 });
    expect(plans.map((p) => p.action)).toEqual(["start", "start", "skip"]);
  });

  it("serves reusable sites even when the cap is used up (they cost nothing)", () => {
    const plans = planSearch({ sources: sites, reusable: new Map([["jobtiger_bg", doneRun({ source: "jobtiger_bg" })]]), usedRuns: 200, cap: 200 });
    expect(plans.map((p) => p.action)).toEqual(["skip", "reuse", "skip"]);
  });
});
