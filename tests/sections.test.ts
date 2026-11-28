import { describe, expect, it } from "vitest";
import { activePage, activeSection, buildSections, hidesTabs, type SectionLabels } from "@/lib/sections";

const labels = Object.fromEntries(
  ["home", "path", "work", "cv", "profile", "allJobs", "company", "cvBuilder", "log", "publicProfile", "settings", "admin"].map((k) => [k, k]),
) as SectionLabels;
const learner = buildSections({ role: "youth", hasCompany: false, isAdmin: false, userId: "u1", labels });
const hrefs = (id: string, s = learner) => s.find((x) => x.id === id)?.pages.map((p) => p.href);

describe("the five sections", () => {
  it("gives a learner Начало, Моят път, Работа, CV and Профил, and no messages section", () => {
    expect(learner.map((s) => s.id)).toEqual(["home", "path", "work", "cv", "profile"]);
    expect(hrefs("path")).toEqual(["/path"]);
    expect(hrefs("work")).toEqual(["/internships"]);
    expect(hrefs("cv")).toEqual(["/cv", "/log"]);
    expect(hrefs("profile")).toEqual(["/profile/u1", "/settings"]);
  });

  it("adds My company under Work and Verify under Profile when they apply", () => {
    const s = buildSections({ role: "youth", hasCompany: true, isAdmin: true, userId: "u2", labels });
    expect(hrefs("work", s)).toEqual(["/internships", "/company"]);
    expect(hrefs("profile", s)).toEqual(["/profile/u2", "/settings", "/admin"]);
  });

  it("gives old employer accounts their company, without the game or the CV", () => {
    const employer = buildSections({ role: "employer", hasCompany: true, isAdmin: false, userId: "e", labels });
    expect(employer.map((s) => s.id)).toEqual(["home", "work", "profile"]);
  });

  it("puts every page in its section", () => {
    for (const [url, id] of [
      ["/path", "path"], ["/learn/abc", "path"], ["/interview/ch1", "path"], ["/career", "path"],
      ["/internships/42", "work"], ["/jobs", "work"], ["/jobs/7", "work"], ["/messages/x", "work"], ["/applications", "work"],
      ["/cv", "cv"], ["/log", "cv"], ["/profile/u1", "profile"], ["/settings", "profile"],
    ] as const) expect(activeSection(url, learner)?.id, url).toBe(id);
    expect(activeSection("/profile/someone-else", learner)).toBeUndefined();
    expect(activePage("/log", activeSection("/log", learner))?.href).toBe("/log");
  });

  it("hides the tabs on full-screen pages only", () => {
    expect(hidesTabs("/learn/abc")).toBe(true);
    expect(hidesTabs("/internships/1/apply")).toBe(true);
    expect(hidesTabs("/messages/abc")).toBe(true);
    expect(hidesTabs("/path")).toBe(false);
    expect(hidesTabs("/interview")).toBe(false);
  });
});
