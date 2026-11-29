import { describe, expect, it } from "vitest";
import { activePage, activeSection, buildSections, hidesTabs, type SectionLabels } from "@/lib/sections";

const labels = Object.fromEntries(
  ["home", "path", "career", "work", "cv", "allJobs", "company", "cvBuilder", "log"].map((k) => [k, k]),
) as SectionLabels;
const learner = buildSections({ role: "youth", labels });
const hrefs = (id: string, s = learner) => s.find((x) => x.id === id)?.pages.map((p) => p.href);

describe("the five sections", () => {
  it("gives a learner Начало, Моят път, Кариера, Работа and CV, and no messages or profile section", () => {
    expect(learner.map((s) => s.id)).toEqual(["home", "path", "career", "work", "cv"]);
    expect(hrefs("path")).toEqual(["/path"]);
    expect(hrefs("career")).toEqual(["/career"]);
    expect(hrefs("work")).toEqual(["/internships", "/companies"]);
    expect(hrefs("cv")).toEqual(["/cv", "/log"]);
  });

  it("puts Companies under Work for everybody (a person adds the first company from it)", () => {
    const s = buildSections({ role: "youth", labels });
    expect(hrefs("work", s)).toEqual(["/internships", "/companies"]);
  });

  it("gives old employer accounts their company, without the game or the CV", () => {
    const employer = buildSections({ role: "employer", labels });
    expect(employer.map((s) => s.id)).toEqual(["home", "work"]);
  });

  it("puts every page in its section", () => {
    for (const [url, id] of [
      ["/path", "path"], ["/learn/abc", "path"], ["/interview/ch1", "path"], ["/career", "career"],
      ["/internships/42", "work"], ["/jobs", "work"], ["/jobs/7", "work"], ["/messages/x", "work"], ["/applications", "work"],
      ["/cv", "cv"], ["/log", "cv"], ["/companies", "work"], ["/companies/abc/settings", "work"],
    ] as const) expect(activeSection(url, learner)?.id, url).toBe(id);
    // the profile has no section: Settings and profiles show no tab as active
    expect(activeSection("/settings", learner)).toBeUndefined();
    expect(activeSection("/profile/u1", learner)).toBeUndefined();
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
