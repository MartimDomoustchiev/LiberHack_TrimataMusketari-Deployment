import { describe, expect, it } from "vitest";
import { activePage, activeSection, buildSections, hidesTabs, type SectionLabels } from "@/lib/sections";

const labels = Object.fromEntries(
  ["home", "path", "career", "jobs", "careerCareer", "cv", "company", "cvBuilder", "log"].map((k) => [k, k]),
) as SectionLabels;
const learner = buildSections({ role: "youth", labels });
const hrefs = (id: string, s = learner) => s.find((x) => x.id === id)?.pages.map((p) => p.href);

describe("the sections", () => {
  it("gives a learner Начало, Кариера (with the tabs Моят път, Кариера and Работа), Companies and CV, and no messages or profile section", () => {
    expect(learner.map((s) => s.id)).toEqual(["home", "career", "companies", "cv"]);
    expect(hrefs("career")).toEqual(["/career/career", "/internships"]);
    expect(hrefs("companies")).toEqual(["/companies"]);
    expect(hrefs("cv")).toEqual(["/cv", "/log"]);
  });

  it("gives everybody Companies, a person adds the first company from it", () => {
    const s = buildSections({ role: "youth", labels });
    expect(hrefs("companies", s)).toEqual(["/companies"]);
  });

  it("gives old employer accounts their company, without the game or the CV", () => {
    const employer = buildSections({ role: "employer", labels });
    expect(employer.map((s) => s.id)).toEqual(["home", "companies"]);
  });

  it("puts every page in its section", () => {
    for (const [url, id] of [
      ["/path", "career"], ["/learn/abc", "career"], ["/interview/ch1", "career"], ["/career/career", "career"],
      ["/internships/42", "career"], ["/jobs", "career"], ["/jobs/7", "career"], ["/messages/x", "career"],
      ["/cv", "cv"], ["/log", "cv"], ["/companies", "companies"], ["/companies/abc/settings", "companies"],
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
