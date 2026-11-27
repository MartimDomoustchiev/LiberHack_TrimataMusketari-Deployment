import { describe, expect, it } from "vitest";
import { buildCoverPrompt, hasNoExperience } from "@/lib/ai/cover";
import { DICTS } from "@/lib/i18n/dictionaries";
import type { Profile } from "@/lib/types";

const profile = {
  id: "u1",
  role: "youth",
  full_name: "Мария Петрова",
  headline: "",
  bio: "",
  city: "София",
  company_name: "",
  declared_skills: [],
  skills: [],
  open_to: [],
  is_discoverable: false,
  onboarded: true,
} as Profile;

const listing = {
  title: "Стажант уеб програмиране",
  company: "Acme",
  description: "Работа по сайтове.",
  skills: ["HTML"],
  who_can_apply: "Вече си направил поне един сайт",
};

function payload(prompt: string) {
  return JSON.parse(prompt.replace(/^Data \(JSON\):\n/, ""));
}

describe("buildCoverPrompt", () => {
  it("keeps what the employer wants apart from facts about the applicant", () => {
    const { prompt } = buildCoverPrompt(profile, listing, [], null, DICTS.bg);
    const data = payload(prompt);
    expect(data.employer_wants.requirements).toBe(listing.who_can_apply);
    expect(JSON.stringify(data.applicant_facts)).not.toContain(listing.who_can_apply);
  });

  it("tells the model requirements are not facts about the applicant", () => {
    const { system } = buildCoverPrompt(profile, listing, [], null, DICTS.bg);
    expect(system).toMatch(/NOT information about the applicant/);
  });

  it("switches to a motivation-only letter when there is no experience", () => {
    const empty = buildCoverPrompt(profile, listing, [], null, DICTS.bg);
    expect(empty.noExperience).toBe(true);
    expect(empty.system).toMatch(/no recorded experience/);

    const withSkill = buildCoverPrompt({ ...profile, skills: ["Figma"] }, listing, [], null, DICTS.bg);
    expect(withSkill.noExperience).toBe(false);
    expect(withSkill.system).not.toMatch(/no recorded experience/);
  });

  it("counts achievements as experience", () => {
    expect(hasNoExperience(profile, [{ title: "Сайт", description: "", skills: [] }])).toBe(false);
    expect(hasNoExperience(profile, [])).toBe(true);
  });

  it("asks for gender-neutral wording in Bulgarian only", () => {
    expect(buildCoverPrompt(profile, listing, [], null, DICTS.bg).system).toMatch(/gender is unknown/);
    expect(buildCoverPrompt(profile, listing, [], null, DICTS.en).system).not.toMatch(/gender is unknown/);
  });
});
