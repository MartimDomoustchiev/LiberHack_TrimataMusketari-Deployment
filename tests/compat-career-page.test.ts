import { createElement, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { careerEn } from "@/lib/i18n/career";
import { emptyProfileFacts, type ProfileFacts } from "@/lib/linkedin/facts-types";
import { normalizeSkill, type JobProfile, type Requirement, type SkillKey } from "@/lib/contracts";
import type { SkillOrigin } from "@/lib/compat/levels-core";

vi.mock("server-only", () => ({}));

const USER = "11111111-1111-4111-8111-111111111111";
const JOB_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const JOB_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const JOB_C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const m = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NOT_FOUND");
  }),
  redirect: vi.fn((to: string) => {
    throw new Error(`REDIRECT:${to}`);
  }),
  requireOnboarded: vi.fn(),
  getOptionalUser: vi.fn(),
  createClient: vi.fn(),
  loadOwnRoles: vi.fn(),
  loadSkillProfile: vi.fn(),
  getProfileFacts: vi.fn(),
  trackCompat: vi.fn(),
  recommendCareers: vi.fn(),
}));

vi.mock("next/navigation", () => ({ notFound: m.notFound, redirect: m.redirect }));
vi.mock("next/server", () => ({ NextResponse: { json: vi.fn() } }));
vi.mock("@/lib/session", () => ({ requireOnboarded: m.requireOnboarded, getOptionalUser: m.getOptionalUser }));
vi.mock("@/lib/supabase/server", () => ({ createClient: m.createClient }));
vi.mock("@/lib/career/t", () => ({ getCareerT: async () => ({ lang: "en", t: { ai: { language: "English" } }, c: careerEn }) }));
vi.mock("@/lib/career/interests", () => ({ loadOwnRoles: m.loadOwnRoles }));
vi.mock("@/lib/compat/levels", () => ({ loadSkillProfile: m.loadSkillProfile }));
vi.mock("@/lib/compat/snapshots", () => ({ trackCompat: m.trackCompat }));
vi.mock("@/lib/linkedin/facts", () => ({ getProfileFacts: m.getProfileFacts }));
vi.mock("@/lib/career/careers", () => ({ recommendCareers: m.recommendCareers }));
vi.mock("@/app/actions/career-careers", () => ({ chooseCareer: vi.fn(), addDreamCareer: vi.fn() }));
vi.mock("@/components/career/certificates-section", () => ({ CertificatesSection: () => null }));
vi.mock("@/components/career/positions-section", () => ({ PositionsSection: () => null }));
vi.mock("@/components/career/linkedin-import-card", () => ({ LinkedInImportCard: () => null }));

import CareerPage from "@/app/career/page";
import CareerLayout from "@/app/career/layout";
import { CareerCard } from "@/components/career/career-card";
import { CareerChosen } from "@/components/career/career-chosen";
import { RecommendedCareers } from "@/components/career/career-list";
import { LinkedInImportCard } from "@/components/career/linkedin-import-card";

const k = normalizeSkill;
const req = (skill: string, weight: 1 | 2 | 3 = 3, minLevel = 50): Requirement => ({ skill: k(skill), label: skill, weight, minLevel });
const role = (id: string, title: string, requirements: Requirement[] = [req("react")]): JobProfile => ({ id, source: "role", title, company: null, city: null, url: null, level: "junior", requirements });

/** Every React element in a tree that has not been rendered yet (so async components are only looked at, never run). */
function elements(node: ReactNode, found: { type: unknown; props: Record<string, unknown> }[] = []) {
  if (Array.isArray(node)) node.forEach((n) => elements(n, found));
  else if (isValidElement(node)) {
    const el = node as unknown as { type: unknown; props: Record<string, unknown> };
    found.push(el);
    elements(el.props.children as ReactNode, found);
  }
  return found;
}
const ofType = (tree: ReactNode, type: unknown) => elements(tree).filter((e) => e.type === type);

beforeEach(() => {
  vi.stubEnv("FEATURE_V3", "1");
  // every query the page makes is a chain of eq / limit / order that ends in maybeSingle
  const chain: () => unknown = () => {
    const q: Record<string, unknown> = { eq: () => q, limit: () => q, order: () => q, maybeSingle: async () => ({ data: { dream: "game developer", id: "p1" } }) };
    return q;
  };
  const supabase = { from: () => ({ select: () => chain() }) };
  m.notFound.mockClear();
  m.redirect.mockClear();
  m.requireOnboarded.mockReset().mockResolvedValue({ supabase, user: { id: USER }, profile: { role: "youth", headline: "Dev", declared_skills: ["React"], skills: ["React"] } });
  m.createClient.mockReset();
  m.getOptionalUser.mockReset().mockResolvedValue({ supabase: {}, user: { id: USER }, profile: null });
  m.loadOwnRoles.mockReset().mockResolvedValue({ roles: [], chosen: null });
  m.loadSkillProfile.mockReset().mockResolvedValue({ levels: new Map<SkillKey, number>([[k("react"), 60]]), origins: new Map<SkillKey, SkillOrigin>([[k("react"), "linkedin"]]) });
  m.getProfileFacts.mockReset().mockResolvedValue({ ...emptyProfileFacts(), headline: "Dev" } satisfies ProfileFacts);
  m.trackCompat.mockReset().mockResolvedValue(new Map());
  m.recommendCareers.mockReset().mockResolvedValue({ roles: [], usedFallback: false });
});

afterEach(() => vi.unstubAllEnvs());

describe("the /career layout (the first checks, before anything streams)", () => {
  it("with FEATURE_V3 off it answers 404 (notFound) and does not even look at the session", async () => {
    vi.stubEnv("FEATURE_V3", "");
    await expect(CareerLayout({ children: "page" })).rejects.toThrow("NOT_FOUND");
    expect(m.notFound).toHaveBeenCalledTimes(1);
    expect(m.getOptionalUser).not.toHaveBeenCalled();
  });

  it("sends a signed-out visitor to /login with the way back, as a real redirect", async () => {
    m.getOptionalUser.mockResolvedValue({ supabase: {}, user: null, profile: null });
    await expect(CareerLayout({ children: "page" })).rejects.toThrow("REDIRECT:/login?next=%2Fcareer");
    expect(m.redirect).toHaveBeenCalledWith("/login?next=%2Fcareer");
  });

  it("lets the page through for a signed-in user when the flag is on", async () => {
    expect(await CareerLayout({ children: "page" })).toBe("page");
    expect(m.notFound).not.toHaveBeenCalled();
    expect(m.redirect).not.toHaveBeenCalled();
  });
});

describe("the /career page with FEATURE_V3 off", () => {
  it("also refuses by itself (a layout is not a security boundary): 404, no sign-in check, no data read", async () => {
    vi.stubEnv("FEATURE_V3", "");
    await expect(CareerPage()).rejects.toThrow("NOT_FOUND");
    expect(m.requireOnboarded).not.toHaveBeenCalled();
    expect(m.loadOwnRoles).not.toHaveBeenCalled();
    expect(m.loadSkillProfile).not.toHaveBeenCalled();
    expect(m.getProfileFacts).not.toHaveBeenCalled();
    expect(m.trackCompat).not.toHaveBeenCalled();
  });
});

describe("the /career page", () => {
  it("sends a signed-out visitor away through the session guard and reads nothing", async () => {
    m.requireOnboarded.mockRejectedValue(new Error("REDIRECT:/login"));
    await expect(CareerPage()).rejects.toThrow("REDIRECT:/login");
    expect(m.loadOwnRoles).not.toHaveBeenCalled();
    expect(m.trackCompat).not.toHaveBeenCalled();
  });

  it("sends an employer to the dashboard and reads nothing", async () => {
    m.requireOnboarded.mockResolvedValue({ supabase: {}, user: { id: USER }, profile: { role: "employer", headline: "", declared_skills: [], skills: [] } });
    await expect(CareerPage()).rejects.toThrow("REDIRECT:/dashboard");
    expect(m.loadOwnRoles).not.toHaveBeenCalled();
  });

  it("asks only for the signed-in user's own data, by the id from the session", async () => {
    await CareerPage();
    expect(m.loadOwnRoles.mock.calls[0][1]).toBe(USER);
    expect(m.loadSkillProfile.mock.calls[0][1]).toBe(USER);
    expect(m.getProfileFacts.mock.calls[0][1]).toBe(USER);
  });

  it("splits the person's own careers: the chosen one alone, the others under 'your goals', and none of them repeated in the recommendations", async () => {
    const a = role(JOB_A, "Frontend developer");
    const b = role(JOB_B, "Backend developer", [req("python")]);
    const c = role(JOB_C, "Data analyst", [req("sql")]);
    m.loadOwnRoles.mockResolvedValue({ roles: [a, b, c], chosen: b });
    const tree = await CareerPage();

    const chosen = ofType(tree, CareerChosen);
    expect(chosen).toHaveLength(1);
    expect((chosen[0].props.career as { id: string }).id).toBe(JOB_B);

    const goalIds = ofType(tree, CareerCard).map((e) => (e.props.career as { id: string }).id);
    expect(goalIds.sort()).toEqual([JOB_A, JOB_C].sort());
    expect(goalIds).not.toContain(JOB_B); // the chosen career is not shown twice

    const recommended = ofType(tree, RecommendedCareers);
    expect(recommended).toHaveLength(1);
    expect((recommended[0].props.excludeIds as string[]).sort()).toEqual([JOB_A, JOB_B, JOB_C].sort());
    expect(recommended[0].props.userId).toBe(USER);
    expect(recommended[0].props.dream).toBe("game developer");
  });

  it("with nothing chosen there is no chosen block, and every own career is a goal", async () => {
    m.loadOwnRoles.mockResolvedValue({ roles: [role(JOB_A, "Frontend developer")], chosen: null });
    const tree = await CareerPage();
    expect(ofType(tree, CareerChosen)).toHaveLength(0);
    expect(ofType(tree, CareerCard)).toHaveLength(1);
  });

  it("with no own careers there are no goal cards, and the recommendations exclude nothing", async () => {
    const tree = await CareerPage();
    expect(ofType(tree, CareerCard)).toHaveLength(0);
    expect(ofType(tree, CareerChosen)).toHaveLength(0);
    expect(ofType(tree, RecommendedCareers)[0].props.excludeIds).toEqual([]);
  });

  it("records today's % for the own careers that have one, for the user only", async () => {
    m.loadOwnRoles.mockResolvedValue({ roles: [role(JOB_A, "Frontend developer"), role(JOB_B, "Mystery", [])], chosen: null });
    await CareerPage();
    expect(m.trackCompat).toHaveBeenCalledTimes(1);
    expect(m.trackCompat.mock.calls[0][1]).toBe(USER);
    expect(m.trackCompat.mock.calls[0][2]).toEqual([{ jobProfileId: JOB_A, percent: 100 }]); // no requirements: no snapshot
  });

  it("offers the LinkedIn import in place of careers only when nothing at all is known about the person", async () => {
    m.getProfileFacts.mockResolvedValue(emptyProfileFacts());
    m.loadSkillProfile.mockResolvedValue({ levels: new Map(), origins: new Map() });
    expect(ofType(await CareerPage(), LinkedInImportCard)).toHaveLength(1);
    m.loadSkillProfile.mockResolvedValue({ levels: new Map<SkillKey, number>([[k("react"), 60]]), origins: new Map() });
    expect(ofType(await CareerPage(), LinkedInImportCard)).toHaveLength(0);
  });

  it("is never indexed (it shows the person's own skills and scraped profile data)", async () => {
    const { generateMetadata } = await import("@/app/career/page");
    expect((await generateMetadata()).robots).toEqual({ index: false, follow: false });
  });
});

describe("RecommendedCareers", () => {
  const supabase = {} as SupabaseClient;
  const base = {
    supabase,
    userId: USER,
    lang: "en" as const,
    t: { ai: { language: "English" } } as never,
    c: careerEn,
    profile: { headline: "Dev", declaredSkills: [], skills: [] },
    facts: emptyProfileFacts(),
    dream: "",
    levels: new Map<SkillKey, number>([[k("react"), 60]]),
    origins: new Map<SkillKey, SkillOrigin>([[k("react"), "declared"]]),
    excludeIds: [] as string[],
  };
  const suggestion = (id: string | null, title: string, requirements: Requirement[]) => ({ id, title, level: "junior" as const, requirements });

  it("lists the careers best fit first, with a choose button only for the ones that were saved", async () => {
    m.recommendCareers.mockResolvedValue({ roles: [suggestion(JOB_B, "Backend developer", [req("python")]), suggestion(JOB_A, "Frontend developer", [req("react")]), suggestion(null, "Unsaved role", [req("react")])], usedFallback: false });
    const html = renderToStaticMarkup(await RecommendedCareers(base));
    expect(html.indexOf("Frontend developer")).toBeLessThan(html.indexOf("Backend developer")); // 100% before 0%
    expect(html).toContain(`name="job_profile_id" value="${JOB_A}"`);
    expect(html).toContain(`name="job_profile_id" value="${JOB_B}"`);
    expect(html).not.toContain('name="job_profile_id" value="null"');
    expect(html.match(/name="job_profile_id"/g)).toHaveLength(2); // the unsaved role has no button
    expect(html).toContain(careerEn.careers.notSavedNote.replace("'", "&#x27;")); // the markup escapes the apostrophe
  });

  it("leaves out the careers the person already has under 'your goals'", async () => {
    m.recommendCareers.mockResolvedValue({ roles: [suggestion(JOB_A, "Frontend developer", [req("react")]), suggestion(JOB_B, "Backend developer", [req("python")])], usedFallback: false });
    const html = renderToStaticMarkup(await RecommendedCareers({ ...base, excludeIds: [JOB_A] }));
    expect(html).not.toContain("Frontend developer");
    expect(html).toContain("Backend developer");
  });

  it("passes the signed-in user's own client and id on, and records the % for them", async () => {
    m.recommendCareers.mockResolvedValue({ roles: [suggestion(JOB_A, "Frontend developer", [req("react")])], usedFallback: false });
    await RecommendedCareers(base);
    expect(m.recommendCareers.mock.calls[0][0]).toMatchObject({ supabase, userId: USER, lang: "en" });
    expect(m.trackCompat.mock.calls[0][1]).toBe(USER);
    expect(m.trackCompat.mock.calls[0][2]).toEqual([{ jobProfileId: JOB_A, percent: 100 }]);
  });

  it("says so when the built-in list was used, and shows a calm note when there is nothing", async () => {
    m.recommendCareers.mockResolvedValue({ roles: [suggestion(JOB_A, "Frontend developer", [req("react")])], usedFallback: true });
    expect(renderToStaticMarkup(await RecommendedCareers(base))).toContain(careerEn.careers.fallbackNote);
    m.recommendCareers.mockResolvedValue({ roles: [], usedFallback: false });
    const html = renderToStaticMarkup(await RecommendedCareers(base));
    expect(html).toContain(careerEn.careers.empty);
    expect(html).not.toContain('role="meter"');
  });

  it("a role without requirements shows no bar and no 0%", async () => {
    m.recommendCareers.mockResolvedValue({ roles: [suggestion(JOB_A, "Mystery role", [])], usedFallback: false });
    const html = renderToStaticMarkup(createElement("div", null, await RecommendedCareers(base)));
    expect(html).not.toContain('role="meter"');
    expect(html).not.toContain("0%");
    expect(m.trackCompat.mock.calls[0][2]).toEqual([]);
  });
});
