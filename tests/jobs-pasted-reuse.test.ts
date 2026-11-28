import { describe, expect, it, vi } from "vitest";
import { JOB_PROFILE_COLUMNS, jobProfileToRow } from "@/lib/compat/job-profiles-core";
import { normalizeSkill } from "@/lib/contracts";
import { makeJobsWorld } from "@/lib/jobs/fakes";
import { createPastedJob, parsePastedJob, pastedJobKey } from "@/lib/jobs/pasted";
import { createAdminClient } from "@/lib/supabase/admin";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

const TEXT = "Junior Developer\nWe need a junior who knows React and builds screens for our shop.";
const KEY = pastedJobKey(parsePastedJob(TEXT)!);

function setup() {
  const world = makeJobsWorld([]);
  const findPastedJobProfile = vi.fn(async (key: string) =>
    [...world.profiles.values()].find((profile) => profile.source === "role" && profile.url === key) ?? null,
  );
  return { ...world, deps: { ...world.page, findPastedJobProfile }, findPastedJobProfile };
}

function fakeProfileRead(data: unknown, error: { code: string } | null = null) {
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data, error }),
  };
  const from = vi.fn().mockReturnValue(query);
  vi.mocked(createAdminClient).mockReturnValue({ from } as unknown as ReturnType<typeof createAdminClient>);
  return { from, ...query };
}

describe("pasted job reuse", () => {
  it("returns a saved profile with requirements without spending quota, calling AI or writing", async () => {
    const w = setup();
    const first = await createPastedJob(w.deps, { text: TEXT });
    const saved = [...w.profiles.values()][0];
    const requirements = saved.requirements.map((requirement) => ({ ...requirement }));

    w.state.quotaOk = false;
    w.state.extracted = [];
    expect(await createPastedJob({ ...w.deps, lang: "en" }, { text: TEXT })).toEqual(first);
    expect(first).toEqual({ ok: true, profileId: saved.id });
    expect(w.findPastedJobProfile.mock.calls).toEqual([[KEY], [KEY]]);
    expect(w.calls).toMatchObject({ quota: 1, extract: 1, save: 1, moderate: [["Junior Developer"]] });
    expect(w.profiles.size).toBe(1);
    expect(w.profiles.get(saved.id)?.requirements).toEqual(requirements);
  });

  it("retries extraction and fills in the same profile when it has no requirements", async () => {
    const w = setup();
    const requirements = w.state.extracted;
    w.state.extracted = [];
    const first = await createPastedJob(w.deps, { text: TEXT });
    expect(first.ok).toBe(true);
    expect([...w.profiles.values()][0].requirements).toEqual([]);

    w.state.extracted = requirements;
    expect(await createPastedJob(w.deps, { text: TEXT })).toEqual(first);
    expect(w.calls).toMatchObject({ quota: 2, extract: 2, save: 2 });
    expect(w.profiles.size).toBe(1);
    expect([...w.profiles.values()][0].requirements).toEqual(requirements);
  });

  it("extracts and saves a profile on a miss, including a different ad with the same title", async () => {
    const w = setup();
    const first = await createPastedJob(w.deps, { text: TEXT });
    expect(first.ok).toBe(true);
    expect(w.calls).toMatchObject({ quota: 1, extract: 1, save: 1 });
    expect([...w.profiles.values()][0]).toMatchObject({ url: KEY, source: "role", requirements: w.state.extracted });

    const different = TEXT.replace("React", "Python");
    const python = { skill: normalizeSkill("Python"), label: "Python", weight: 3 as const, minLevel: 50 };
    w.state.extracted = [python];
    const second = await createPastedJob(w.deps, { text: different });
    const differentKey = pastedJobKey(parsePastedJob(different)!);
    expect(second.ok).toBe(true);
    expect(second).not.toEqual(first);
    expect(w.findPastedJobProfile.mock.calls).toEqual([[KEY], [differentKey]]);
    expect(w.calls).toMatchObject({ quota: 2, extract: 2, save: 2 });
    expect([...w.profiles.values()]).toMatchObject([{ url: KEY }, { url: differentKey, requirements: [python] }]);
  });

  it("uses the shared role lookup when called with the existing page dependencies", async () => {
    const w = setup();
    const saved = await w.page.saveJobProfile({
      source: "role", title: "Junior Developer", company: null, city: null, url: KEY, level: "junior", requirements: w.state.extracted,
    });
    const query = fakeProfileRead(jobProfileToRow(saved!));

    expect(await createPastedJob(w.page, { text: TEXT })).toEqual({ ok: true, profileId: saved?.id });
    expect(query.from).toHaveBeenCalledWith("job_profiles");
    expect(query.select).toHaveBeenCalledWith(JOB_PROFILE_COLUMNS);
    expect(query.eq.mock.calls).toEqual([["url", KEY], ["job_source", "role"]]);
    expect(w.calls).toMatchObject({ quota: 0, extract: 0, save: 1, moderate: [] });
  });

  it.each(["PGRST205", "42P01", "PGRST202", "42883"])("returns not ready without spending quota on %s", async (code) => {
    const w = setup();
    fakeProfileRead(null, { code });
    expect(await createPastedJob(w.page, { text: TEXT })).toEqual({ ok: false, reason: "not-ready" });
    expect(w.calls).toMatchObject({ quota: 0, extract: 0, save: 0, moderate: [] });
  });
});
