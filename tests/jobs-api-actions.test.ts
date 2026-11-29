import { beforeEach, describe, expect, it, vi } from "vitest";
import { careerBg, careerEn } from "@/lib/i18n/career";
import { fakeSites, makeJobsWorld, type FakeItem } from "@/lib/jobs/fakes";
import { advanceRun } from "@/lib/jobs/runs";

/**
 * The server actions of the job pages, with everything outside them mocked: sign-in, the database (an in-memory world),
 * the educate adapter and the redirect. They check the flag, the sign-in, the ids and the ownership.
 */

const h = vi.hoisted(() => ({
  disabled: false,
  userId: "user-aaaa",
  world: null as unknown,
  educate: vi.fn(),
  interest: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  // like the real one, redirect() never returns: it throws
  redirect: (to: string) => {
    const err = new Error(`redirect:${to}`) as Error & { to: string };
    err.name = "Redirected";
    err.to = to;
    throw err;
  },
}));
vi.mock("@/lib/career/guard", () => ({ v3Disabled: () => h.disabled }));
vi.mock("@/lib/session", () => ({ requireOnboarded: async () => ({ supabase: {}, user: { id: h.userId }, profile: {} }) }));
vi.mock("@/lib/career/t", async () => {
  const { careerBg } = await import("@/lib/i18n/career");
  return { getCareerT: async () => ({ lang: "bg", t: {}, c: careerBg }) };
});
vi.mock("@/lib/jobs/server", () => ({
  runDeps: () => (h.world as { deps: unknown }).deps,
  pageDeps: () => ({ ...(h.world as World).page, findPastedJobProfile: async () => null }),
}));
vi.mock("@/lib/jobs/interests", () => ({ recordEducateInterest: (...args: unknown[]) => h.interest(...args) }));
vi.mock("@/app/actions/learn", () => ({ educateMeForJob: (...args: unknown[]) => h.educate(...args) }));

const { educateForJob, importJobLink, importJobText } = await import("@/app/actions/career-jobs");

const sites = fakeSites();
const ALL = [sites.dev, sites.jobsbg, sites.tiger, sites.zaplata, sites.linkedin];
type World = ReturnType<typeof makeJobsWorld>;
let w: World;

const form = (fields: Record<string, string | undefined>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) f.set(k, v);
  return f;
};
const redirectTarget = async (run: () => Promise<unknown>) => {
  try {
    await run();
  } catch (err) {
    if (err instanceof Error && err.name === "Redirected") return (err as Error & { to: string }).to;
    throw err;
  }
  return null;
};

const AD: FakeItem = { id: "r1", title: "Junior React Developer", url: "https://dev.bg/company/example/jobads/junior-react", stack: ["React", "TypeScript"], description: "React work" };
const TEXT = "Junior React Developer\nExample Ltd is looking for a junior developer who knows React and TypeScript to join the team.";

beforeEach(() => {
  h.disabled = false;
  h.userId = "user-aaaa";
  h.educate.mockReset();
  h.educate.mockResolvedValue({ ok: false, error: "V3 learning tables are unavailable" });
  h.interest.mockReset();
  w = makeJobsWorld(ALL, { env: {} });
  h.world = w;
});

async function knownJob(): Promise<string> {
  w.apify.plans.set(sites.dev.actor, { items: [AD] });
  const state = await importJobLink(undefined, form({ link: AD.url! }));
  if (state?.status !== "polling") throw new Error("expected polling");
  const polled = await advanceRun(w.deps, { runId: state.runId, userId: "user-aaaa" });
  return polled.ok ? polled.jobs[0].id : "";
}

describe("importJobLink", () => {
  it("answers 'not ready' without touching anything when the flag is off", async () => {
    h.disabled = true;
    expect(await importJobLink(undefined, form({ link: AD.url! }))).toEqual({ status: "error", message: careerBg.common.notReady });
    expect(w.apify.started).toHaveLength(0);
    expect(w.store.runs).toHaveLength(0);
  });

  it("starts one run for a supported link and hands the run id to the page to poll", async () => {
    const state = await importJobLink(undefined, form({ link: AD.url! }));
    expect(state).toMatchObject({ status: "polling" });
    expect(w.apify.started).toHaveLength(1);
    expect(w.store.runs[0]).toMatchObject({ userId: "user-aaaa", url: AD.url, status: "running" });
  });

  it("redirects straight to the job page when the ad is already known", async () => {
    const jobId = await knownJob();
    const to = await redirectTarget(() => importJobLink(undefined, form({ link: AD.url! })));
    expect(to).toBe(`/jobs/${jobId}`);
    expect(w.apify.started).toHaveLength(1);
  });

  it("an unknown site, an http link or a site that can't open one link asks for the job text", async () => {
    for (const link of ["https://example.com/job/1", "http://dev.bg/x", "https://www.zaplata.bg/jobs/1", "https://www.jobs.bg/job/1"]) {
      expect(await importJobLink(undefined, form({ link }))).toEqual({ status: "paste", message: careerBg.jobs.pasteInstead });
    }
    expect(w.apify.started).toHaveLength(0);
  });

  it("asks for a link when the box is empty, and says 'not available' when Apify is not configured", async () => {
    expect(await importJobLink(undefined, form({ link: "  " }))).toEqual({ status: "error", message: careerBg.jobs.errLinkEmpty });
    w.apify.isConfigured = false;
    expect(await importJobLink(undefined, form({ link: AD.url! }))).toEqual({ status: "error", message: careerBg.jobs.errNotConfigured });
  });

  it("says 'not ready' when the tables are missing", async () => {
    w.store.notReady = true;
    expect(await importJobLink(undefined, form({ link: AD.url! }))).toEqual({ status: "error", message: careerBg.common.notReady });
  });
});

describe("importJobText", () => {
  it("builds a job from the text and goes to its page", async () => {
    const to = await redirectTarget(() => importJobText(undefined, form({ text: TEXT })));
    expect(to).toMatch(/^\/jobs\/pasted\/[0-9a-f-]{36}$/);
    expect(w.apify.started).toHaveLength(0); // nothing is scraped
  });

  it("refuses short text, and says so when the AI quota is used up", async () => {
    expect(await importJobText(undefined, form({ text: "tiny" }))).toEqual({ status: "error", message: careerBg.jobs.errPasteShort });
    w.state.quotaOk = false;
    expect(await importJobText(undefined, form({ text: TEXT }))).toEqual({ status: "error", message: "quota used up" });
  });

  it("answers 'not ready' when the flag is off or profiles can't be saved yet", async () => {
    w.state.saveFails = true;
    expect(await importJobText(undefined, form({ text: TEXT }))).toEqual({ status: "error", message: careerBg.common.notReady });
    h.disabled = true;
    expect(await importJobText(undefined, form({ text: TEXT }))).toEqual({ status: "error", message: careerBg.common.notReady });
  });
});

describe("educateForJob", () => {
  it("answers 'not ready' without doing anything when the flag is off", async () => {
    h.disabled = true;
    expect(await educateForJob(undefined, form({ kind: "external", id: "00000000-0000-4000-8000-000000000001" }))).toEqual({ status: "error", message: careerBg.common.notReady });
    expect(h.educate).not.toHaveBeenCalled();
    expect(h.interest).not.toHaveBeenCalled();
  });

  it("records the click and shows the learning action's exact error message", async () => {
    const jobId = await knownJob();
    const state = await educateForJob(undefined, form({ kind: "external", id: jobId }));
    expect(state).toEqual({ status: "error", message: "V3 learning tables are unavailable" });
    expect(h.interest).toHaveBeenCalledTimes(1);
    const profileId = h.interest.mock.calls[0][1] as string;
    expect(h.interest.mock.calls[0][0]).toBe("user-aaaa");
    expect(h.educate).toHaveBeenCalledExactlyOnceWith(profileId, undefined);
    expect(w.store.jobs[0].jobProfileId).toBe(profileId);
  });

  it("reports how many steps were added when the real function answers", async () => {
    const jobId = await knownJob();
    h.educate.mockResolvedValue({ ok: true, addedSteps: 3 });
    expect(await educateForJob(undefined, form({ kind: "external", id: jobId }))).toEqual({ status: "ok", added: 3 });
  });

  it.each(["true", "0", "yes", " 1"])("asks to confirm when replace is %j", async (replace) => {
    const jobId = await knownJob();
    h.educate.mockResolvedValue({ ok: false, error: "Confirm replacement", confirmReplace: true });
    expect(await educateForJob(undefined, form({ kind: "external", id: jobId, replace }))).toEqual({ status: "confirm-replace", message: "Confirm replacement" });
    expect(h.educate).toHaveBeenCalledExactlyOnceWith(w.store.jobs[0].jobProfileId, undefined);
    expect(h.interest).toHaveBeenCalledTimes(1);
  });

  it("forwards replace=1 on confirmation without recording interest twice", async () => {
    const jobId = await knownJob();
    const fields = { kind: "external", id: jobId };
    h.educate.mockResolvedValueOnce({ ok: false, error: "Confirm replacement", confirmReplace: true });
    const state = await educateForJob(undefined, form(fields));
    expect(state).toEqual({ status: "confirm-replace", message: "Confirm replacement" });
    const profileId = w.store.jobs[0].jobProfileId;
    expect(h.interest).toHaveBeenCalledExactlyOnceWith(h.userId, profileId);
    expect(h.educate).toHaveBeenNthCalledWith(1, profileId, undefined);

    h.educate.mockResolvedValueOnce({ ok: true, addedSteps: 3 });
    expect(await educateForJob(state, form({ ...fields, replace: "1" }))).toEqual({ status: "ok", added: 3 });
    expect(h.educate).toHaveBeenNthCalledWith(2, profileId, { replace: true });
    expect(h.interest).toHaveBeenCalledTimes(1);
  });

  it("refuses an ad the person never asked for, and forged or malformed ids", async () => {
    const jobId = await knownJob();
    h.userId = "user-bbbb"; // somebody else
    expect(await educateForJob(undefined, form({ kind: "external", id: jobId, replace: "1" }))).toEqual({ status: "error", message: careerBg.common.errGeneric });
    h.userId = "user-aaaa";
    for (const fields of [
      { kind: "external", id: "not-a-uuid" },
      { kind: "external", id: "00000000-0000-4000-8000-0000000fffff" },
      { kind: "other", id: jobId },
      { kind: " external", id: jobId },
      { kind: "", id: "" },
      { id: jobId },
    ]) {
      expect(await educateForJob(undefined, form(fields))).toEqual({ status: "error", message: careerBg.common.errGeneric });
    }
    expect(h.educate).not.toHaveBeenCalled();
    expect(h.interest).not.toHaveBeenCalled();
  });

  it("works for a job built from pasted text, but not for a profile that does not exist", async () => {
    const to = await redirectTarget(() => importJobText(undefined, form({ text: TEXT })));
    const profileId = to!.split("/").at(-1)!;
    h.educate.mockResolvedValueOnce({ ok: false, error: "Confirm replacement", confirmReplace: true });
    const state = await educateForJob(undefined, form({ kind: "profile", id: profileId }));
    expect(state).toEqual({ status: "confirm-replace", message: "Confirm replacement" });
    expect(h.educate).toHaveBeenCalledExactlyOnceWith(profileId, undefined);
    h.educate.mockResolvedValueOnce({ ok: false, error: "The AI is busy" });
    expect(await educateForJob(state, form({ kind: "profile", id: profileId, replace: "1" }))).toEqual({ status: "error", message: "The AI is busy" });
    expect(h.educate).toHaveBeenNthCalledWith(2, profileId, { replace: true });
    expect(h.interest).toHaveBeenCalledExactlyOnceWith(h.userId, profileId);
    h.educate.mockClear();
    expect(await educateForJob(undefined, form({ kind: "profile", id: "00000000-0000-4000-8000-0000000fffff" }))).toEqual({ status: "error", message: careerBg.jobs.educateNoProfile });
    expect(h.educate).not.toHaveBeenCalled();
  });

  it("cannot use the pasted-job form to bypass ownership of an external ad", async () => {
    const jobId = await knownJob();
    await educateForJob(undefined, form({ kind: "external", id: jobId }));
    const profileId = w.store.jobs[0].jobProfileId!;
    h.educate.mockClear();
    h.interest.mockClear();
    h.userId = "user-bbbb";
    expect(await educateForJob(undefined, form({ kind: "profile", id: profileId, replace: "1" }))).toEqual({ status: "error", message: careerBg.jobs.educateNoProfile });
    expect(h.educate).not.toHaveBeenCalled();
    expect(h.interest).not.toHaveBeenCalled();
  });

  it("has no profile to build a path from yet when profiles can't be saved: a calm message, nothing recorded", async () => {
    w.state.saveFails = true;
    const jobId = await knownJob();
    expect(await educateForJob(undefined, form({ kind: "external", id: jobId }))).toEqual({ status: "error", message: careerBg.jobs.educateNoProfile });
    expect(h.interest).not.toHaveBeenCalled();
  });
});

describe("strings", () => {
  it("has a Bulgarian and an English text for every job key, none empty and no emoji", () => {
    expect(Object.keys(careerBg.jobs).sort()).toEqual(Object.keys(careerEn.jobs).sort());
    const emoji = /\p{Extended_Pictographic}/u;
    // a block of short texts (whatToLearn) is checked text by text
    const texts = (lang: typeof careerBg.jobs) => Object.entries(lang).flatMap(([key, value]) =>
      typeof value === "string" ? [[key, value] as const] : Object.entries(value as Record<string, string>).map(([inner, text]) => [key + "." + inner, text] as const));
    for (const lang of [careerBg.jobs, careerEn.jobs]) {
      for (const [key, value] of texts(lang)) {
        expect(typeof value, key).toBe("string");
        expect(value.trim().length, key).toBeGreaterThan(0);
        expect(emoji.test(value), key).toBe(false);
      }
    }
  });

  it("keeps the same placeholders in both languages", () => {
    const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of Object.keys(careerEn.jobs) as (keyof typeof careerEn.jobs)[]) {
      const en = careerEn.jobs[key];
      const bg = careerBg.jobs[key];
      if (typeof en === "string") {
        expect(holes(bg as string), key).toEqual(holes(en));
        continue;
      }
      // a block of short texts (for example whatToLearn): every text is checked
      for (const inner of Object.keys(en as object)) {
        const value = (en as Record<string, unknown>)[inner];
        if (typeof value === "string") expect(holes((bg as Record<string, string>)[inner]), key + "." + inner).toEqual(holes(value));
      }
    }
  });
});
