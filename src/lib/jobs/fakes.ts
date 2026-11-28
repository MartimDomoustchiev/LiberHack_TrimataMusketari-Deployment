import type { ApifyRun } from "@/lib/apify/client";
import {
  normalizeSkill,
  type ExternalJob,
  type JobProfile,
  type Requirement,
  type SkillKey,
} from "@/lib/contracts";
import type { ExternalSourceId } from "@/lib/jobs/types";
import { MemoryJobsStore } from "@/lib/jobs/memory-store";
import type { JobSource } from "@/lib/jobs/source";
import type { ApifyApi, PageDeps, RunDeps } from "@/lib/jobs/types";

/**
 * Test doubles for the job search: fake sites, a fake Apify and ready-made `RunDeps`. They are only imported by the
 * tests (no network, no database, no registry), and all data in them is SYNTHETIC ("Example Ltd"), never a real ad.
 * The item shape the fake sites read is invented for the tests; it says nothing about any real actor's output.
 */

/** What a fake actor run does. `status` is what `getRun` reports for it. */
export type FakeRunPlan = { status?: string; items?: unknown[]; startError?: boolean; getRunError?: boolean };

export class FakeApify implements ApifyApi {
  isConfigured = true;
  started: { actor: string; input: unknown; opts?: { maxItems?: number; timeoutSecs?: number } }[] = [];
  /** Per actor name. An actor without a plan succeeds with no items. */
  plans = new Map<string, FakeRunPlan>();
  getRunCalls = 0;
  getItemsCalls = 0;
  /** Runs inside `startRun`, before it answers: lets a test look at the database at that moment. */
  onStart?: (actor: string) => void;
  private runs = new Map<string, FakeRunPlan>();

  configured(): boolean {
    return this.isConfigured;
  }

  async startRun(actor: string, input: unknown, opts?: { maxItems?: number; timeoutSecs?: number }): Promise<ApifyRun> {
    this.onStart?.(actor);
    const plan = this.plans.get(actor) ?? {};
    if (plan.startError) throw new Error("apify is down");
    this.started.push({ actor, input, opts });
    const id = `run${this.started.length}`;
    this.runs.set(id, plan);
    return { id, status: "READY", datasetId: `ds${id}`, startedAt: null, finishedAt: null };
  }

  async getRun(runId: string): Promise<ApifyRun> {
    this.getRunCalls += 1;
    const plan = this.runs.get(runId);
    if (!plan) throw new Error("unknown run");
    if (plan.getRunError) throw new Error("network");
    return { id: runId, status: plan.status ?? "SUCCEEDED", datasetId: `ds${runId}`, startedAt: null, finishedAt: null };
  }

  async getItems(datasetId: string, opts?: { limit?: number }): Promise<unknown[]> {
    this.getItemsCalls += 1;
    const plan = this.runs.get(datasetId.slice(2));
    return (plan?.items ?? []).slice(0, opts?.limit ?? 100);
  }
}

/** The item shape the fake sites understand (invented for the tests). Extra keys are carried over on purpose, like a sloppy mapper would. */
export type FakeItem = {
  id?: string;
  title?: string;
  url?: string;
  company?: string;
  city?: string;
  salary?: string;
  posted?: string;
  description?: string;
  stack?: string[];
  [key: string]: unknown;
};

export function fakeSource(opts: { id: ExternalSourceId; name: string; host: string; actor?: string; singleLink?: boolean; optIn?: string }): JobSource {
  const { id, host } = opts;
  return {
    id,
    name: opts.name,
    actor: opts.actor ?? `fake/${id}`,
    optIn: opts.optIn,
    matches: (url) => url.hostname === host || url.hostname.endsWith(`.${host}`),
    searchInput: (keyword, maxResults) => ({ query: keyword, max: maxResults }),
    urlInput: (url) => (opts.singleLink === false ? null : { startUrls: [{ url }] }),
    toExternalJob: (raw) => {
      const item = raw as FakeItem | null;
      if (!item || !item.title || !item.url) return null;
      // a sloppy mapper: it also passes on whatever else the item carries (here: recruiter fields)
      const extras = Object.fromEntries(Object.entries(item).filter(([key]) => key.startsWith("poster")));
      return {
        source: id,
        sourceJobId: String(item.id ?? item.url),
        url: item.url,
        title: item.title,
        company: item.company ?? null,
        city: item.city ?? null,
        salaryText: item.salary ?? null,
        postedAt: item.posted ?? null,
        description: item.description ?? null,
        techStack: Array.isArray(item.stack) ? item.stack : [],
        ...extras,
      } as ExternalJob;
    },
  };
}

/** The five sites of the plan, as fakes (jobs.bg is off until its env var is "1", like the real one). */
export function fakeSites(): Record<"dev" | "jobsbg" | "tiger" | "zaplata" | "linkedin", JobSource> {
  return {
    dev: fakeSource({ id: "dev.bg", name: "dev.bg", host: "dev.bg" }),
    jobsbg: fakeSource({
      id: "jobs.bg", name: "jobs.bg", host: "jobs.bg", singleLink: false, optIn: "ENABLE_JOBS_BG",
    }),
    tiger: fakeSource({ id: "jobtiger.bg", name: "jobtiger.bg", host: "jobtiger.bg" }),
    zaplata: fakeSource({ id: "zaplata.bg", name: "zaplata.bg", host: "zaplata.bg", singleLink: false }),
    linkedin: fakeSource({ id: "linkedin.com", name: "LinkedIn", host: "linkedin.com" }),
  };
}

/** `RunDeps` over an in-memory store, a fake Apify and a clock the test moves by hand. */
export function makeRunDeps(sources: JobSource[], opts: { maxRunsPerDay?: number; now?: string; env?: Record<string, string | undefined> } = {}) {
  const store = new MemoryJobsStore();
  const apify = new FakeApify();
  const clock = { ms: Date.parse(opts.now ?? "2026-11-28T10:00:00.000Z") };
  const env = opts.env ?? {};
  const enabled = (s: JobSource) => !s.optIn || env[s.optIn] === "1";
  const deps: RunDeps = {
    store,
    apify,
    now: () => new Date(clock.ms),
    maxRunsPerDay: opts.maxRunsPerDay ?? 200,
    sources: () => sources.filter(enabled),
    sourceById: (id) => sources.find((s) => s.id === id),
    sourceForUrl: (raw) => {
      let url: URL;
      try {
        url = new URL(raw.trim());
      } catch {
        return null;
      }
      return url.protocol === "https:" ? (sources.find((s) => s.matches(url)) ?? null) : null;
    },
    isSourceEnabled: enabled,
  };
  return { deps, store, apify, clock, advance: (ms: number) => void (clock.ms += ms) };
}

/**
 * `RunDeps` and `PageDeps` over ONE in-memory world, with the three compat functions mocked (levels, profiles,
 * requirements). `state` is what a test changes (quota, the person's levels, what the "model" answers); `calls` counts what
 * was used.
 */
export function makeJobsWorld(sources: JobSource[], opts: { maxRunsPerDay?: number; now?: string; env?: Record<string, string | undefined> } = {}) {
  const w = makeRunDeps(sources, opts);
  const react = normalizeSkill("react");
  const typescript = normalizeSkill("typescript");
  const profiles = new Map<string, JobProfile>();
  const calls = { moderate: [] as string[][], extract: 0, save: 0, quota: 0, extractInputs: [] as { title: string; description: string | null; guard: boolean }[] };
  const state = {
    quotaOk: true,
    /** A pasted title containing this word is refused by the fake moderation. */
    blockedWord: "forbiddenword",
    saveFails: false,
    levels: new Map<SkillKey, number>([[react, 70]]),
    extracted: [
      { skill: react, label: "React", weight: 3, minLevel: 50 },
      { skill: typescript, label: "TypeScript", weight: 2, minLevel: 50 },
    ] as Requirement[],
    /** What the keyword scan (no AI) finds when the guard says no. The real one needs two recognised skills, else it finds nothing. */
    fallback: [] as Requirement[],
  };

  const page: PageDeps = {
    store: w.store,
    sourceById: w.deps.sourceById,
    now: w.deps.now,
    lang: "bg",
    loadLevels: async () => state.levels,
    loadJobProfile: async (id) => profiles.get(id) ?? null,
    // Same rules as the real `saveJobProfile` (src/lib/compat/job-profiles.ts): a profile with a link is saved by that link
    // (an upsert); one WITHOUT a link is shared by source + title + level + company + city, and the first requirements win.
    saveJobProfile: async (profile) => {
      calls.save += 1;
      if (state.saveFails) return null;
      const existing =
        profile.url !== null
          ? [...profiles.values()].find((p) => p.url === profile.url)
          : [...profiles.values()].find(
              (p) =>
                p.url === null &&
                p.source === profile.source &&
                p.level === profile.level &&
                p.title.toLowerCase() === profile.title.toLowerCase() &&
                p.company === profile.company &&
                p.city === profile.city,
            );
      if (existing && profile.url === null && existing.requirements.length > 0) return existing;
      const saved: JobProfile = { ...profile, id: existing?.id ?? `00000000-0000-4000-8000-${String(9000 + profiles.size).padStart(12, "0")}` };
      profiles.set(saved.id, saved);
      return saved;
    },
    extractRequirements: async (input) => {
      calls.extract += 1;
      const allowed = input.guard ? await input.guard() : true;
      calls.extractInputs.push({ title: input.title, description: input.description, guard: allowed });
      return allowed ? state.extracted : state.fallback;
    },
    moderate: async (texts) => {
      calls.moderate.push(texts);
      return texts.some((x) => x.toLowerCase().includes(state.blockedWord)) ? "blocked by moderation" : null;
    },
    takeQuota: async () => {
      calls.quota += 1;
      return state.quotaOk ? { ok: true } : { ok: false, message: "quota used up" };
    },
  };
  return { ...w, page, profiles, calls, state };
}
