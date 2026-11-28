import { describe, expect, it } from "vitest";
import { activePage, activeSection, buildSections, hidesTabs, type SectionLabels } from "@/lib/sections";

const labels = Object.fromEntries(
  ["home", "path", "work", "messages", "profile", "map", "interview", "career", "internships", "jobs", "applications",
    "company", "publicProfile", "cv", "log", "settings", "admin"].map((k) => [k, k]),
) as SectionLabels;
const learner = buildSections({ role: "youth", v3: true, hasCompany: false, isAdmin: false, userId: "u1", labels });

describe("the five sections", () => {
  it("gives a learner Начало, Моят път, Работа, Съобщения and Профил", () => {
    expect(learner.map((s) => s.id)).toEqual(["home", "path", "work", "messages", "profile"]);
    expect(learner.find((s) => s.id === "path")?.pages.map((p) => p.href)).toEqual(["/path", "/interview", "/career"]);
    expect(learner.find((s) => s.id === "work")?.pages.map((p) => p.href)).toEqual(["/internships", "/jobs", "/applications"]);
    expect(learner.find((s) => s.id === "profile")?.pages.map((p) => p.href)).toEqual(["/profile/u1", "/cv", "/log", "/settings"]);
  });

  it("adds My company under Work and Verify under Profile when they apply", () => {
    const s = buildSections({ role: "experienced", v3: true, hasCompany: true, isAdmin: true, userId: "u2", labels });
    expect(s.find((x) => x.id === "work")?.pages.at(-1)?.href).toBe("/company");
    expect(s.find((x) => x.id === "profile")?.pages.at(-1)?.href).toBe("/admin");
  });

  it("keeps the v3 pages out when v3 is off, and gives old employer accounts four sections", () => {
    const off = buildSections({ role: "youth", v3: false, hasCompany: false, isAdmin: false, userId: "u", labels });
    expect(off.find((s) => s.id === "path")?.pages.map((p) => p.href)).toEqual(["/path"]);
    const employer = buildSections({ role: "employer", v3: true, hasCompany: true, isAdmin: false, userId: "e", labels });
    expect(employer.map((s) => s.id)).toEqual(["home", "work", "messages", "profile"]);
  });

  it("finds the section and tab of a URL", () => {
    expect(activeSection("/learn/abc", learner)?.id).toBe("path");
    expect(activeSection("/interview/ch1", learner)?.id).toBe("path");
    expect(activeSection("/internships/42", learner)?.id).toBe("work");
    expect(activeSection("/profile/u1", learner)?.id).toBe("profile");
    expect(activeSection("/profile/someone-else", learner)).toBeUndefined();
    expect(activeSection("/messages/x", learner)?.id).toBe("messages");
    const work = activeSection("/jobs/7", learner);
    expect(activePage("/jobs/7", work)?.href).toBe("/jobs");
  });

  it("hides the tabs on full-screen pages only", () => {
    expect(hidesTabs("/learn/abc")).toBe(true);
    expect(hidesTabs("/internships/1/apply")).toBe(true);
    expect(hidesTabs("/messages/abc")).toBe(true);
    expect(hidesTabs("/path")).toBe(false);
    expect(hidesTabs("/interview")).toBe(false);
  });
});
