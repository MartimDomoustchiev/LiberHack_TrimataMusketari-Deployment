import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { careerBg, careerEn } from "@/lib/i18n/career";

/**
 * Renders the client form with `useActionState` replaced, so the state each form is "in" can be chosen. The guarded
 * actions are tagged with their fallback text, which is how the replacement tells the link form from the PDF form.
 */
const mocks = vi.hoisted(() => ({
  states: { url: undefined as unknown, pdf: undefined as unknown },
  guardCalls: [] as { action: unknown; fallback: string }[],
}));

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useActionState: (action: { fallback?: string }) => [action.fallback === careerEn.linkedin.errFetch || action.fallback === careerBg.linkedin.errFetch ? mocks.states.url : mocks.states.pdf, vi.fn(), false],
}));
vi.mock("@/app/actions/career-linkedin", () => ({ importLinkedIn: vi.fn(), importLinkedInPdf: vi.fn() }));
vi.mock("@/lib/linkedin/guard-action", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/linkedin/guard-action")>();
  return {
    ...real,
    guardAction: (action: never, fallback: string) => {
      mocks.guardCalls.push({ action, fallback });
      return Object.assign(real.guardAction(action, fallback), { fallback });
    },
  };
});

import { importLinkedIn, importLinkedInPdf } from "@/app/actions/career-linkedin";
import { LinkedInImportForm } from "@/components/career/linkedin-import-form";

const text = careerEn.linkedin;
const html = (lang: "en" | "bg" = "en") => renderToStaticMarkup(createElement(LinkedInImportForm, { text: lang === "bg" ? careerBg.linkedin : text, existing: null }));
const confirmBoxes = (out: string) => (out.match(/<input[^>]*name="confirm_name"[^>]*>/g) ?? []).length;

beforeEach(() => {
  mocks.states.url = undefined;
  mocks.states.pdf = undefined;
  mocks.guardCalls.length = 0;
});

describe("LinkedInImportForm: a failing server action must not replace the page", () => {
  it("runs both server actions through guardAction, with a calm fallback message for each form", () => {
    html();
    expect(mocks.guardCalls).toEqual([
      { action: importLinkedIn, fallback: text.errFetch },
      { action: importLinkedInPdf, fallback: text.errPdfRead },
    ]);
    // the fallback tells the person what to do next, in both languages
    expect(text.errFetch).toMatch(/PDF/);
    expect(text.errPdfRead.length).toBeGreaterThan(10);
    mocks.guardCalls.length = 0;
    html("bg");
    expect(mocks.guardCalls.map((c) => c.fallback)).toEqual([careerBg.linkedin.errFetch, careerBg.linkedin.errPdfRead]);
  });
});

describe("LinkedInImportForm: confirming a profile with a different name", () => {
  it("shows no confirm box at first", () => {
    expect(confirmBoxes(html())).toBe(0);
  });

  it("shows the box in the link form after a name mismatch, with a visible label, and shows the error", () => {
    mocks.states.url = { error: text.errNameMismatch };
    const out = html();
    expect(confirmBoxes(out)).toBe(1);
    expect(out).toContain(text.errNameMismatch);
    expect(out).toContain(text.nameConfirmCheck);
    // the checkbox sits inside a label that carries the text, so it is announced and clickable
    expect(out).toMatch(/<label[^>]*>\s*<input[^>]*name="confirm_name"[^>]*\/?>\s*<span>My name on LinkedIn is different, but this is my own profile\.<\/span>\s*<\/label>/);
    // the box is optional: ticking it is the person's decision
    expect(out.match(/<input[^>]*name="confirm_name"[^>]*>/)?.[0]).not.toContain("required");
  });

  it("shows the box in the PDF form after a name mismatch there, and not for other errors", () => {
    mocks.states.pdf = { error: text.errNameMismatch };
    expect(confirmBoxes(html())).toBe(1);
    mocks.states.pdf = { error: text.errPdfRead };
    mocks.states.url = { error: text.errFetch };
    expect(confirmBoxes(html())).toBe(0);
  });

  it("is in Bulgarian first", () => {
    mocks.states.url = { error: careerBg.linkedin.errNameMismatch };
    const out = html("bg");
    expect(confirmBoxes(out)).toBe(1);
    expect(out).toContain("Името ми в LinkedIn е различно, но това е моят профил.");
  });
});
