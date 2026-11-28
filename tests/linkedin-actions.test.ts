import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import type { ImportDeps } from "@/lib/linkedin/import-flow";
import { factsFromActorItems } from "@/lib/linkedin/parse";
import { PDF_MAX_BYTES } from "@/lib/linkedin/pdf";

vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  revalidatePath: vi.fn(),
  deps: null as unknown as ImportDeps,
  depsFactory: vi.fn(),
}));
vi.mock("@/lib/session", () => ({ requireUser: mocks.requireUser, requireOnboarded: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("next/navigation", () => ({ notFound: vi.fn(), redirect: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/career/t", async () => {
  const { careerEn } = await import("@/lib/i18n/career");
  return { getCareerT: async () => ({ lang: "en", t: { ai: { quota: "quota" } }, c: careerEn }) };
});
vi.mock("@/lib/linkedin/deps", () => ({
  createImportDeps: (...args: unknown[]) => {
    mocks.depsFactory(...args);
    return mocks.deps;
  },
}));

import { importLinkedIn, importLinkedInPdf } from "@/app/actions/career-linkedin";
import { careerEn } from "@/lib/i18n/career";

const c = careerEn;
const fixtureItems = JSON.parse(readFileSync(new URL("./fixtures/v3/linkedin-profile.json", import.meta.url), "utf8")) as unknown[];
const fixtureFacts = factsFromActorItems(fixtureItems);
const URL_OK = "https://www.linkedin.com/in/ivan-test-example";
const PDF = "%PDF-1.4 synthetic profile";

type Spies = { [K in keyof ImportDeps]: Mock<ImportDeps[K]> };

function makeDeps(): Spies {
  return {
    now: vi.fn(() => new Date("2026-11-28T12:00:00Z")),
    lastImport: vi.fn(async () => ({ state: "ok", fetchedAt: null })),
    takeScrapeAttempt: vi.fn(async () => ({ ok: true })),
    fetchProfile: vi.fn(async () => fixtureItems),
    readPdf: vi.fn(async () => ({ facts: fixtureFacts, name: "Ivan Test" })),
    takeQuota: vi.fn(async () => ({ ok: true })),
    save: vi.fn(async () => "ok"),
    readProfileFields: vi.fn(async () => ({ headline: "", city: "", declared_skills: [] })),
    isBlocked: vi.fn(async () => false),
    writeProfileFields: vi.fn(async () => ["headline", "city", "skills"]),
    replaceEvidence: vi.fn(async () => "ok"),
  } as unknown as Spies;
}

const urlForm = (over: Record<string, string | null> = {}) => {
  const fd = new FormData();
  const values: Record<string, string | null> = { linkedin_url: URL_OK, consent: "on", ...over };
  for (const [k, v] of Object.entries(values)) if (v !== null) fd.set(k, v);
  return fd;
};
const pdfForm = (file: Blob | string | null, over: Record<string, string | null> = {}) => {
  const fd = new FormData();
  const values: Record<string, string | null> = { consent: "on", ...over };
  for (const [k, v] of Object.entries(values)) if (v !== null) fd.set(k, v);
  if (file !== null) fd.set("pdf", file as string | Blob);
  return fd;
};
const pdfFile = (content: string | Uint8Array, name = "Profile.pdf") => new File([content as BlobPart], name, { type: "application/pdf" });

let deps: Spies;
beforeEach(() => {
  vi.clearAllMocks();
  process.env.FEATURE_V3 = "1";
  deps = makeDeps();
  mocks.deps = deps;
  mocks.requireUser.mockResolvedValue({ supabase: { tag: "user-client" }, user: { id: "me" }, profile: { role: "youth" } });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  delete process.env.FEATURE_V3;
  vi.restoreAllMocks();
});

describe("importLinkedIn", () => {
  it("is off behind the feature flag: it answers 'not ready' and does nothing else", async () => {
    delete process.env.FEATURE_V3;
    expect(await importLinkedIn(undefined, urlForm())).toEqual({ error: c.common.notReady });
    expect(mocks.requireUser).not.toHaveBeenCalled();
    expect(deps.fetchProfile).not.toHaveBeenCalled();
    process.env.FEATURE_V3 = "0";
    expect(await importLinkedIn(undefined, urlForm())).toEqual({ error: c.common.notReady });
  });

  it("needs a signed-in user: when there is none the sign-in redirect stops everything", async () => {
    mocks.requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(importLinkedIn(undefined, urlForm())).rejects.toThrow("NEXT_REDIRECT");
    expect(deps.lastImport).not.toHaveBeenCalled();
    expect(deps.fetchProfile).not.toHaveBeenCalled();
  });

  it("is not for employers", async () => {
    mocks.requireUser.mockResolvedValue({ supabase: {}, user: { id: "me" }, profile: { role: "employer" } });
    expect(await importLinkedIn(undefined, urlForm())).toEqual({ error: c.common.notReady });
    expect(deps.fetchProfile).not.toHaveBeenCalled();
  });

  it("refuses without the ticked 'this is my own public profile' box", async () => {
    for (const consent of [null, "", "off", "true", "yes"]) {
      expect(await importLinkedIn(undefined, urlForm({ consent }))).toEqual({ error: c.linkedin.errConsent });
    }
    expect(deps.lastImport).not.toHaveBeenCalled();
    expect(deps.fetchProfile).not.toHaveBeenCalled();
  });

  it("refuses a link that is not a LinkedIn profile without calling anything", async () => {
    for (const bad of ["http://www.linkedin.com/in/ivan-test", "https://linkedin.com.evil.com/in/ivan-test", "https://www.linkedin.com/company/example", "", null]) {
      expect(await importLinkedIn(undefined, urlForm({ linkedin_url: bad }))).toEqual({ error: c.linkedin.errUrl });
    }
    expect(deps.fetchProfile).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("imports the signed-in user's profile, ignores any user id in the form, and returns the stable { ok, message } shape", async () => {
    const result = await importLinkedIn(undefined, urlForm({ user_id: "victim", userId: "victim", id: "victim" }));
    expect(result).toMatchObject({ ok: true });
    expect(Object.keys(result ?? {}).sort()).toEqual(["message", "ok"]);
    expect(result?.message).toContain("Your profile is imported.");
    expect(result?.message).toContain("Skills: 5");
    expect(result?.message).toContain("We filled in your headline, city, skills.");
    expect(deps.fetchProfile).toHaveBeenCalledExactlyOnceWith("ivan-test-example");
    expect(deps.save.mock.calls[0][0]).toBe("me");
    expect(deps.replaceEvidence.mock.calls[0][0]).toBe("me");
    expect(JSON.stringify([...deps.save.mock.calls, ...deps.writeProfileFields.mock.calls, ...deps.replaceEvidence.mock.calls])).not.toContain("victim");
    expect(mocks.depsFactory).toHaveBeenCalledWith({ tag: "user-client" }, expect.anything()); // the user's own client
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("refuses a second import within a day with the hours left", async () => {
    deps.lastImport.mockResolvedValue({ state: "ok", fetchedAt: "2026-11-28T10:00:00Z" });
    expect(await importLinkedIn(undefined, urlForm())).toEqual({ error: "You imported your profile recently. Try again in 22 h." });
    expect(deps.fetchProfile).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("tells the person when the daily attempts are used up, and never calls Apify", async () => {
    deps.takeScrapeAttempt.mockResolvedValue({ ok: false, reason: "limit" });
    expect(await importLinkedIn(undefined, urlForm())).toEqual({ error: c.linkedin.errAttempts });
    expect(deps.fetchProfile).not.toHaveBeenCalled();
  });

  it("checks that the profile is the person's own, from the account name in the session (never from the form)", async () => {
    mocks.requireUser.mockResolvedValue({
      supabase: { tag: "user-client" },
      user: { id: "me" },
      profile: { role: "youth", full_name: "Мария Петрова", first_name: "Мария", last_name: "Петрова" },
    });
    // a form field cannot supply the account name
    expect(await importLinkedIn(undefined, urlForm({ first_name: "Ivan", last_name: "Test", full_name: "Ivan Test" }))).toEqual({ error: c.linkedin.errNameMismatch });
    expect(deps.save).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
    // the person confirms that this is their own profile under another name
    expect(await importLinkedIn(undefined, urlForm({ confirm_name: "on" }))).toMatchObject({ ok: true });
    expect(deps.save).toHaveBeenCalledOnce();
    // only an "on" box counts
    deps.save.mockClear();
    expect(await importLinkedIn(undefined, urlForm({ confirm_name: "true" }))).toEqual({ error: c.linkedin.errNameMismatch });
    expect(deps.save).not.toHaveBeenCalled();
  });

  it("accepts the same person written in Cyrillic on the account and in Latin on LinkedIn", async () => {
    mocks.requireUser.mockResolvedValue({ supabase: {}, user: { id: "me" }, profile: { role: "youth", full_name: "Иван Тест", first_name: "Иван", last_name: "Тест" } });
    expect(await importLinkedIn(undefined, urlForm())).toMatchObject({ ok: true });
  });

  it("answers 'not ready' without calling Apify when the table is missing", async () => {
    deps.lastImport.mockResolvedValue({ state: "not-ready" });
    expect(await importLinkedIn(undefined, urlForm())).toEqual({ error: c.common.notReady });
    expect(deps.fetchProfile).not.toHaveBeenCalled();
  });

  it("offers the PDF fallback when Apify fails, and the message holds nothing from the error", async () => {
    deps.fetchProfile.mockRejectedValue(new Error("SECRET-TOKEN ivan-test-example"));
    const result = await importLinkedIn(undefined, urlForm());
    expect(result).toEqual({ error: c.linkedin.errFetch });
    expect(result?.error).toMatch(/PDF/);
    expect(JSON.stringify(result)).not.toMatch(/SECRET-TOKEN|ivan-test-example/);
  });
});

describe("importLinkedInPdf", () => {
  it("is off behind the feature flag and for employers, and needs the consent box", async () => {
    delete process.env.FEATURE_V3;
    expect(await importLinkedInPdf(undefined, pdfForm(pdfFile(PDF)))).toEqual({ error: c.common.notReady });
    expect(mocks.requireUser).not.toHaveBeenCalled();
    process.env.FEATURE_V3 = "1";
    mocks.requireUser.mockResolvedValue({ supabase: {}, user: { id: "me" }, profile: { role: "employer" } });
    expect(await importLinkedInPdf(undefined, pdfForm(pdfFile(PDF)))).toEqual({ error: c.common.notReady });
    mocks.requireUser.mockResolvedValue({ supabase: {}, user: { id: "me" }, profile: { role: "youth" } });
    expect(await importLinkedInPdf(undefined, pdfForm(pdfFile(PDF), { consent: null }))).toEqual({ error: c.linkedin.errConsent });
    expect(deps.readPdf).not.toHaveBeenCalled();
  });

  it("refuses a missing file, a text field instead of a file, and an empty file", async () => {
    expect(await importLinkedInPdf(undefined, pdfForm(null))).toEqual({ error: c.linkedin.errNoFile });
    expect(await importLinkedInPdf(undefined, pdfForm("not a file"))).toEqual({ error: c.linkedin.errNoFile });
    expect(await importLinkedInPdf(undefined, pdfForm(pdfFile("")))).toEqual({ error: c.linkedin.errNoFile });
    expect(deps.readPdf).not.toHaveBeenCalled();
  });

  it("checks the first bytes, not the name or the type the browser reports", async () => {
    const disguised = [pdfFile("<html><script>alert(1)</script></html>", "resume.pdf"), pdfFile("PK\u0003\u0004zip", "profile.pdf"), pdfFile("%PD", "p.pdf"), pdfFile(" %PDF-1.4", "p.pdf")];
    for (const file of disguised) {
      expect(await importLinkedInPdf(undefined, pdfForm(file))).toEqual({ error: c.linkedin.errPdfType });
    }
    expect(deps.readPdf).not.toHaveBeenCalled();
    expect(deps.takeQuota).not.toHaveBeenCalled();
  });

  it("refuses a file over 2 MB and accepts one of exactly 2 MB", async () => {
    const big = new Uint8Array(PDF_MAX_BYTES + 1);
    big.set(new TextEncoder().encode("%PDF-1.4"));
    expect(await importLinkedInPdf(undefined, pdfForm(pdfFile(big)))).toEqual({ error: c.linkedin.errPdfSize });
    expect(deps.readPdf).not.toHaveBeenCalled();

    const limit = new Uint8Array(PDF_MAX_BYTES);
    limit.set(new TextEncoder().encode("%PDF-1.4"));
    expect(await importLinkedInPdf(undefined, pdfForm(pdfFile(limit)))).toMatchObject({ ok: true });
  });

  it("reads a real PDF, then continues exactly like the link import", async () => {
    const result = await importLinkedInPdf(undefined, pdfForm(pdfFile(PDF)));
    expect(result).toMatchObject({ ok: true });
    expect(Object.keys(result ?? {}).sort()).toEqual(["message", "ok"]);
    expect(deps.takeQuota).toHaveBeenCalledWith("me");
    const sent = deps.readPdf.mock.calls[0][0] as Uint8Array;
    expect(new TextDecoder().decode(sent)).toBe(PDF);
    expect(deps.save.mock.calls[0][0]).toBe("me");
    expect(deps.replaceEvidence).toHaveBeenCalledOnce();
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("applies the own-profile check to the PDF too, with the same confirm box", async () => {
    mocks.requireUser.mockResolvedValue({ supabase: {}, user: { id: "me" }, profile: { role: "youth", first_name: "Мария", last_name: "Петрова" } });
    expect(await importLinkedInPdf(undefined, pdfForm(pdfFile(PDF)))).toEqual({ error: c.linkedin.errNameMismatch });
    expect(deps.save).not.toHaveBeenCalled();
    expect(await importLinkedInPdf(undefined, pdfForm(pdfFile(PDF), { confirm_name: "on" }))).toMatchObject({ ok: true });
  });

  it("shows the quota message when the AI quota is used up, and reads nothing", async () => {
    deps.takeQuota.mockResolvedValue({ ok: false, message: "You have used all AI requests this hour." });
    expect(await importLinkedInPdf(undefined, pdfForm(pdfFile(PDF)))).toEqual({ error: "You have used all AI requests this hour." });
    expect(deps.readPdf).not.toHaveBeenCalled();
  });

  it("answers with a friendly message when the PDF cannot be read", async () => {
    deps.readPdf.mockRejectedValue(new Error("model down"));
    expect(await importLinkedInPdf(undefined, pdfForm(pdfFile(PDF)))).toEqual({ error: c.linkedin.errPdfRead });
  });
});
