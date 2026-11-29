import { createElement, isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { careerBg, careerEn } from "@/lib/i18n/career";
import type { ImportSummary } from "@/lib/linkedin/facts";

vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({
  getOptionalUser: vi.fn(),
  loadImportSummary: vi.fn(),
  lang: "en" as "en" | "bg",
}));
vi.mock("@/app/actions/career-linkedin", () => ({ importLinkedIn: vi.fn(), importLinkedInPdf: vi.fn() }));
vi.mock("@/lib/session", () => ({ getOptionalUser: mocks.getOptionalUser }));
vi.mock("@/lib/linkedin/facts", () => ({ loadImportSummary: mocks.loadImportSummary }));
vi.mock("@/lib/i18n/server", () => ({ formatDate: (_t: unknown, iso: string) => `date(${iso})` }));
vi.mock("@/lib/career/t", async () => {
  const { careerEn: en, careerBg: bg } = await import("@/lib/i18n/career");
  return { getCareerT: async () => ({ lang: mocks.lang, t: {}, c: mocks.lang === "bg" ? bg : en }) };
});

import { LinkedInImportCard } from "@/components/career/linkedin-import-card";
import { LinkedInImportForm, type ExistingImport } from "@/components/career/linkedin-import-form";

const COUNTS = { experience: 3, education: 2, skills: 5, languages: 2, certifications: 2, projects: 1 };
const user = { id: "me" };
const okSummary = (over: Partial<Extract<ImportSummary, { state: "ok" }>> = {}): ImportSummary => ({ state: "ok", fetchedAt: "2026-11-27T12:00:00Z", counts: COUNTS, reimportInHours: 0, ...over });

beforeEach(() => {
  process.env.FEATURE_V3 = "1";
  mocks.lang = "en";
  mocks.getOptionalUser.mockResolvedValue({ supabase: { tag: "client" }, user, profile: { role: "youth" } });
  mocks.loadImportSummary.mockResolvedValue({ state: "none" });
});
afterEach(() => {
  delete process.env.FEATURE_V3;
  vi.clearAllMocks();
});

describe("LinkedInImportCard (server component)", () => {
  it("renders nothing when the feature flag is off, and does not even look the user up", async () => {
    delete process.env.FEATURE_V3;
    expect(await LinkedInImportCard()).toBeNull();
    expect(mocks.getOptionalUser).not.toHaveBeenCalled();
  });

  it("renders nothing for a signed-out visitor, an account without a profile, or an employer", async () => {
    mocks.getOptionalUser.mockResolvedValue({ supabase: {}, user: null, profile: null });
    expect(await LinkedInImportCard()).toBeNull();
    mocks.getOptionalUser.mockResolvedValue({ supabase: {}, user, profile: null });
    expect(await LinkedInImportCard()).toBeNull();
    mocks.getOptionalUser.mockResolvedValue({ supabase: {}, user, profile: { role: "employer" } });
    expect(await LinkedInImportCard()).toBeNull();
    expect(mocks.loadImportSummary).not.toHaveBeenCalled();
  });

  it("renders nothing while the table does not exist (nothing could be saved)", async () => {
    mocks.loadImportSummary.mockResolvedValue({ state: "not-ready" });
    expect(await LinkedInImportCard()).toBeNull();
  });

  it("reads only the signed-in user's own summary, with the user's own client", async () => {
    await LinkedInImportCard();
    expect(mocks.loadImportSummary).toHaveBeenCalledWith({ tag: "client" }, "me");
  });

  it("passes the texts of the page's language and no import when there is none", async () => {
    for (const lang of ["en", "bg"] as const) {
      mocks.lang = lang;
      const element = (await LinkedInImportCard()) as ReactElement<{ text: unknown; existing: unknown; compact: boolean }>;
      expect(isValidElement(element)).toBe(true);
      expect(element.props.text).toBe(lang === "bg" ? careerBg.linkedin : careerEn.linkedin);
      expect(element.props.existing).toBeNull();
      expect(element.props.compact).toBe(false);
    }
  });

  it("passes a summary of an existing import, and hides the compact card once there is one", async () => {
    mocks.loadImportSummary.mockResolvedValue(okSummary({ reimportInHours: 5 }));
    const element = (await LinkedInImportCard()) as ReactElement<{ existing: ExistingImport }>;
    expect(element.props.existing).toEqual({ dateLabel: "date(2026-11-27T12:00:00Z)", counts: COUNTS, reimportInHours: 5 });
    expect(await LinkedInImportCard({ compact: true })).toBeNull();
    mocks.loadImportSummary.mockResolvedValue({ state: "none" });
    expect(await LinkedInImportCard({ compact: true })).not.toBeNull();
  });
});

describe("LinkedInImportForm (rendered)", () => {
  const html = (over: { existing?: ExistingImport | null; lang?: "en" | "bg" } = {}) =>
    renderToStaticMarkup(createElement(LinkedInImportForm, { text: over.lang === "bg" ? careerBg.linkedin : careerEn.linkedin, existing: over.existing ?? null }));

  /** The first <input> tag that contains the given attribute text (attribute order does not matter). */
  const inputWith = (out: string, attr: string) => (out.match(/<input[^>]*>/g) ?? []).find((tag) => tag.includes(attr));

  it("shows the title, the link field with its label, the consent line and the required consent box", () => {
    const out = html();
    expect(out).toContain("Add your LinkedIn profile");
    expect(out).toMatch(/<label[^>]*for="[^"]+-url"[^>]*>LinkedIn profile link<\/label>/);
    const url = inputWith(out, 'name="linkedin_url"');
    expect(url).toContain('type="text"');
    expect(url).toContain("required");
    expect(url).toMatch(/id="[^"]+-url"/); // the label points at it
    expect(out).toContain("We use publicly indexed information from your profile");
    expect(out).not.toMatch(/haiku|claude/i);
    const consent = inputWith(out, 'name="consent"');
    expect(consent).toContain('type="checkbox"');
    expect(consent).toContain("required");
    expect(out).toContain("This is my own public LinkedIn profile.");
    expect(out).toMatch(/method="post"/);
  });

  it("has an obvious skip and the PDF alternative", () => {
    const out = html();
    expect(out).toContain("Skip for now");
    expect(out).toContain("Upload your LinkedIn PDF instead");
    expect(out).toContain("Import my profile");
  });

  it("says nothing about reading until the import runs, but keeps a polite live region ready", () => {
    const out = html();
    expect(out).not.toContain("Reading your profile…");
    expect(out).toMatch(/role="status"[^>]*aria-live="polite"|aria-live="polite"[^>]*role="status"/);
  });

  it("is in Bulgarian first when the page is", () => {
    const out = html({ lang: "bg" });
    expect(out).toContain("Добави LinkedIn профила си");
    expect(out).toContain("Използваме публично индексираната информация от профила ти.");
    expect(out).toContain("Пропусни за сега");
    expect(out).not.toContain("Add your LinkedIn profile");
  });

  it("shows what was imported instead of the form while a new import is not allowed yet", () => {
    const out = html({ existing: { dateLabel: "27 Nov 2026", counts: COUNTS, reimportInHours: 5 } });
    expect(out).toContain("Imported on 27 Nov 2026");
    expect(out).toContain("Experience: 3 · Education: 2 · Skills: 5 · Languages: 2 · Certificates: 2 · Projects: 1");
    expect(out).toContain("You can update it again in 5 h.");
    expect(out).not.toContain("<form");
    expect(out).not.toContain("Skip for now");
  });

  it("offers an update, tucked away, once a new import is allowed", () => {
    const out = html({ existing: { dateLabel: "1 Nov 2026", counts: COUNTS, reimportInHours: 0 } });
    expect(out).toContain("<details>");
    expect(out).toContain("Update from LinkedIn");
    expect(out).toContain("<form");
  });

  it("has no emoji and no external link", () => {
    for (const lang of ["en", "bg"] as const) {
      const out = html({ lang });
      expect(out).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(out).not.toMatch(/<a /);
    }
  });
});
