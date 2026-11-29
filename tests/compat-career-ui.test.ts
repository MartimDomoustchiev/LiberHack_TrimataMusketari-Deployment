import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/actions/career-careers", () => ({ chooseCareer: vi.fn(), addDreamCareer: vi.fn() }));
vi.mock("@/app/actions/learn", () => ({ createLearningPath: vi.fn() }));
vi.mock("@/app/actions/path", () => ({ deletePath: vi.fn(), activatePath: vi.fn() }));

import { CareerCard } from "@/components/career/career-card";
import { CareerChosen } from "@/components/career/career-chosen";
import { CareerDreamForm } from "@/components/career/career-dream-form";
import { buildCareerCards, rankCareers } from "@/lib/career/careers-core";
import { normalizeSkill, type SkillKey } from "@/lib/contracts";
import { careerBg, careerEn } from "@/lib/i18n/career";

const k = normalizeSkill;
const ID = "22222222-2222-4222-8222-222222222222";
const levels = new Map<SkillKey, number>([[k("react"), 60]]);
const role = (requirements: { skill: SkillKey; label: string; weight: 1 | 2 | 3; minLevel: number }[]) => ({ id: ID as string | null, title: "Frontend developer", level: "junior" as const, requirements });
const cardOf = (requirements: Parameters<typeof role>[0], id: string | null = ID) => {
  const ranked = rankCareers([{ ...role(requirements), id }], levels);
  return buildCareerCards(ranked, { levels, origins: new Map(), evidenceLabels: careerEn.careers.evidence, deltas: new Map() })[0];
};
const req = (skill: string, weight: 1 | 2 | 3 = 3, minLevel = 50) => ({ skill: k(skill), label: skill, weight, minLevel });

describe("career UI", () => {
  it("a card with requirements shows the bar, the level and a choose form with the job id only", () => {
    const html = renderToStaticMarkup(createElement(CareerCard, { career: cardOf([req("react"), req("sql")]), c: careerEn, headingId: "h1" }));
    expect(html).toContain("Frontend developer");
    expect(html).toContain(careerEn.careers.levels.junior);
    expect(html).toContain('role="meter"');
    expect(html).toContain(careerEn.careers.choose);
    expect(html).toContain(`name="job_profile_id" value="${ID}"`);
    expect(html).not.toContain('name="user_id"');
  });

  it("a card for a job without requirements shows no bar and no 0%", () => {
    const html = renderToStaticMarkup(createElement(CareerCard, { career: cardOf([]), c: careerEn, headingId: "h1" }));
    expect(html).not.toContain('role="meter"');
    expect(html).not.toContain("0%");
    expect(html).toContain("so there is nothing to compare");
  });

  it("a career that could not be saved has no choose button", () => {
    const html = renderToStaticMarkup(createElement(CareerCard, { career: cardOf([req("react")], null), c: careerEn, headingId: "h1" }));
    expect(html).not.toContain(careerEn.careers.choose);
  });

  it("the chosen career links to the existing path page and says the path is unchanged", () => {
    const html = renderToStaticMarkup(createElement(CareerChosen, { career: cardOf([req("react")]), c: careerBg }));
    expect(html).toContain('href="/path"');
    expect(html).toContain(careerBg.careers.goToPath);
    expect(html).toContain(careerBg.careers.chosenNote);
  });

  it("the dream form has a labelled field", () => {
    const html = renderToStaticMarkup(createElement(CareerDreamForm, { labels: careerEn.careers.dream, maxLength: 120 }));
    expect(html).toContain('for="career-dream"');
    expect(html).toContain('id="career-dream"');
    expect(html).toContain('name="dream"');
  });
});
