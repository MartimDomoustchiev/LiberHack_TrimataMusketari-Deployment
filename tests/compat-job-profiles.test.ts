import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase, type FakeTable, type QueryLog } from "./compat-fake-supabase";

vi.mock("server-only", () => ({}));

const admin = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => admin.client }));

import { loadJobProfile, loadJobProfiles, saveJobProfile } from "@/lib/compat/job-profiles";
import { cleanJobProfileInput, cleanJobUrl, exactIlike, isUuid, jobProfileFromRow } from "@/lib/compat/job-profiles-core";
import { normalizeSkill, type JobProfile } from "@/lib/contracts";

const ID = "22222222-2222-4222-8222-222222222222";
const req = { skill: normalizeSkill("react"), label: "React", weight: 3 as const, minLevel: 50 };
const role: Omit<JobProfile, "id"> = { source: "role", title: "Frontend developer", company: null, city: null, url: null, level: "junior", requirements: [req] };
const row = (extra: Record<string, unknown> = {}) => ({ id: ID, job_source: "role", title: "Frontend developer", company: null, city: null, url: null, job_level: "junior", requirements: [req], ...extra });

function useTable(table: FakeTable | ((log: QueryLog) => FakeTable)) {
  const f = fakeSupabase({ job_profiles: table });
  admin.client = f.client;
  return f.log;
}

beforeEach(() => {
  admin.client = fakeSupabase({}).client;
});

describe("job-profiles-core", () => {
  it("checks uuids", () => {
    expect(isUuid(ID)).toBe(true);
    expect(isUuid("not-a-uuid")).toBe(false);
    expect(isUuid("1; drop table job_profiles")).toBe(false);
    expect(isUuid(null)).toBe(false);
  });

  it("keeps only http(s) links and site paths", () => {
    expect(cleanJobUrl("https://dev.bg/job/1")).toBe("https://dev.bg/job/1");
    expect(cleanJobUrl("/internships/abc")).toBe("/internships/abc");
    expect(cleanJobUrl("javascript:alert(1)")).toBeNull();
    expect(cleanJobUrl("//evil.com/x")).toBeNull();
    expect(cleanJobUrl("https://a.bg/with space")).toBeNull();
    expect(cleanJobUrl("")).toBeNull();
  });

  it("escapes ilike wildcards", () => {
    expect(exactIlike("100%_a\\b")).toBe("100\\%\\_a\\\\b");
  });

  it("refuses a profile with no title, an unknown source or level, or a bad link", () => {
    expect(cleanJobProfileInput({ ...role, title: "  " })).toBeNull();
    expect(cleanJobProfileInput({ ...role, source: "dev.bg" as never })).toBeNull();
    expect(cleanJobProfileInput({ ...role, level: "god" as never })).toBeNull();
    expect(cleanJobProfileInput({ ...role, url: "javascript:alert(1)" })).toBeNull();
    expect(cleanJobProfileInput(role)).toMatchObject({ title: "Frontend developer", url: null });
  });

  it("cleans requirements again when a row is read back", () => {
    const p = jobProfileFromRow(row({ requirements: [{ skill: "ReactJS", weight: 99, minLevel: 900 }, { skill: "" }, "junk"], job_level: "wizard" }));
    expect(p?.level).toBe("junior");
    expect(p?.requirements).toEqual([{ skill: normalizeSkill("react"), label: "ReactJS", weight: 3, minLevel: 100 }]);
    expect(jobProfileFromRow({ id: "bad", source: "role", title: "x" })).toBeNull();
    expect(jobProfileFromRow(null)).toBeNull();
  });
});

describe("saveJobProfile", () => {
  it("a job with a link is upserted on its url", async () => {
    const log = useTable({ data: row({ url: "https://dev.bg/job/1", job_source: "external" }) });
    const saved = await saveJobProfile({ ...role, source: "external", url: "https://dev.bg/job/1" });
    expect(saved?.id).toBe(ID);
    const upsert = log.find((q) => q.op === "upsert");
    expect(upsert).toBeTruthy();
    expect(upsert?.columns).toBe("id, job_source, title, company, city, url, job_level, requirements");
    expect(upsert?.payload).toEqual({
      job_source: "external",
      job_level: "junior",
      title: role.title,
      company: null,
      city: null,
      url: "https://dev.bg/job/1",
      requirements: [req],
    });
    expect(saved).toMatchObject({ source: "external", level: "junior" });
  });

  it("a link-less role is found first and never inserted twice", async () => {
    const log = useTable((q) => (q.op === "select" ? { data: row() } : { data: null }));
    const saved = await saveJobProfile(role);
    expect(saved?.id).toBe(ID);
    expect(log.some((q) => q.op === "insert" || q.op === "upsert")).toBe(false);
    const lookup = log[0];
    expect(lookup.filters).toEqual(expect.arrayContaining([["job_source", "role"], ["job_level", "junior"], ["url", null], ["company", null]]));
  });

  it("matches a title case-insensitively, but exactly (no pattern) when it contains a * wildcard", async () => {
    const plain = useTable({ data: row() });
    await saveJobProfile(role);
    expect(plain[0].filters).toEqual(expect.arrayContaining([["title:ilike", "Frontend developer"]]));

    const star = useTable({ data: row({ title: "C* developer" }) });
    await saveJobProfile({ ...role, title: "C* developer" });
    expect(star[0].filters).toEqual(expect.arrayContaining([["title", "C* developer"]]));
    expect(star[0].filters.some(([col]) => col === "title:ilike")).toBe(false);
  });

  it("a link-less role that does not exist yet is inserted, with no made-up url", async () => {
    let calls = 0;
    const log = useTable((q) => {
      calls += 1;
      return q.op === "insert" ? { data: row() } : { data: calls === 1 ? null : row() };
    });
    const saved = await saveJobProfile(role);
    expect(saved?.id).toBe(ID);
    const insert = log.find((q) => q.op === "insert");
    expect(insert?.payload).toMatchObject({ job_source: "role", job_level: "junior", url: null });
    expect(insert?.payload).not.toHaveProperty("source");
    expect(insert?.payload).not.toHaveProperty("level");
  });

  it("keeps the first requirements of a shared role, and fills them in only when empty", async () => {
    const log = useTable((q) => (q.op === "select" ? { data: row({ requirements: [req] }) } : { data: null }));
    const other = { ...role, requirements: [{ ...req, skill: normalizeSkill("figma"), label: "Figma" }] };
    const saved = await saveJobProfile(other);
    expect(saved?.requirements[0].skill).toBe(normalizeSkill("react"));
    expect(log.some((q) => q.op === "update")).toBe(false);

    const empty = useTable((q) => (q.op === "select" ? { data: row({ requirements: [] }) } : { data: row() }));
    await saveJobProfile(role);
    expect(empty.some((q) => q.op === "update")).toBe(true);
  });

  it("returns null, not an error, when the table does not exist yet", async () => {
    useTable({ error: { code: "PGRST205" } });
    expect(await saveJobProfile(role)).toBeNull();
    expect(await saveJobProfile({ ...role, url: "https://dev.bg/x", source: "external" })).toBeNull();
  });

  it("returns null when the database call throws", async () => {
    useTable({ throws: true });
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await saveJobProfile(role)).toBeNull();
    spy.mockRestore();
  });

  it("refuses bad input before touching the database", async () => {
    const log = useTable({ data: row() });
    expect(await saveJobProfile({ ...role, title: "" })).toBeNull();
    expect(log).toHaveLength(0);
  });
});

describe("loadJobProfile", () => {
  it("reads one row by id and cleans it", async () => {
    useTable({ data: row() });
    expect((await loadJobProfile(ID))?.title).toBe("Frontend developer");
  });

  it("does not query for a malformed id", async () => {
    const log = useTable({ data: row() });
    expect(await loadJobProfile("not-a-uuid")).toBeNull();
    expect(await loadJobProfile("'; select 1; --")).toBeNull();
    expect(log).toHaveLength(0);
  });

  it("is null for a missing table or row", async () => {
    useTable({ error: { code: "42P01" } });
    expect(await loadJobProfile(ID)).toBeNull();
    useTable({ data: null });
    expect(await loadJobProfile(ID)).toBeNull();
  });

  it("loadJobProfiles skips malformed ids and handles a missing table", async () => {
    const log = useTable({ data: [row()] });
    expect(await loadJobProfiles(["x", ID, ID])).toHaveLength(1);
    expect(log[0].filters[0][1]).toEqual([ID]);
    expect(await loadJobProfiles(["x"])).toEqual([]);
    useTable({ error: { code: "PGRST205" } });
    expect(await loadJobProfiles([ID])).toEqual([]);
  });
});
