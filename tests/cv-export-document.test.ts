import { describe, expect, it } from "vitest";
import { buildCvDocument } from "@/lib/cv-export/document";
import type { ProfileFacts } from "@/lib/linkedin/profile-facts";
import { cvExportFixture } from "./fixtures/v3/cv-export";

const emptyFacts: ProfileFacts = {
  headline: null,
  location: null,
  experience: [],
  education: [],
  skills: [],
  languages: [],
  certifications: [],
  projects: [],
};

describe("buildCvDocument", () => {
  it("merges the profile and saved CV with imported facts in Europass order", () => {
    const cv = buildCvDocument(cvExportFixture);
    expect(cv.name).toBe("Неда Каравелчева");
    expect(cv.sections.map((section) => section.title)).toEqual([
      "Лична информация", "Трудов опит", "Образование и обучение", "Езици", "Дигитални умения",
      "Сертификати", "Проекти и постижения",
    ]);
    expect(cv.sections[0].rows).toEqual([
      { label: "Град", paragraphs: ["Пловдив"] },
      { label: "Имейл", paragraphs: ["neda.karavelcheva@example.test"] },
      { label: "Профил", paragraphs: [cvExportFixture.cv.summary] },
    ]);
    expect(cv.sections[1].rows[0]).toMatchObject({
      label: "2023-06 – 2026-10",
      heading: "Анализатор на данни",
    });
    expect(cv.sections[4].rows).toEqual([{ paragraphs: ["SQL · Python · Power BI · Git · Excel"] }]);
  });

  it("keeps visible language names and overall proficiency with only explicit per-skill CEFR levels", () => {
    const cv = buildCvDocument({ ...cvExportFixture, lang: "en" });
    const languages = cv.sections.find((section) => section.title === "Languages");
    expect(languages?.rows).toEqual([
      { label: "Български", paragraphs: ["Майчин език"], details: [] },
      { label: "Английски", paragraphs: [], details: [
        { label: "Listening", value: "C1" },
        { label: "Reading", value: "C1" },
        { label: "Writing", value: "B2" },
      ] },
    ]);
  });

  it("drops deleted and foreign achievements, preserving the edited text for owned sources", () => {
    const cv = buildCvDocument({
      ...cvExportFixture,
      achievements: [{ id: "a2", user_id: "someone-else" }, { id: "a3", user_id: "review-user" }],
      facts: emptyFacts,
    });
    expect(cv.sections.at(-1)?.rows).toEqual([{ bullets: [cvExportFixture.cv.bullets[2].text] }]);
  });

  it("works with the empty facts stub and omits empty sections", () => {
    const cv = buildCvDocument({
      ...cvExportFixture,
      lang: "en",
      profile: { ...cvExportFixture.profile, city: " ", email: null, headline: "", skills: [] },
      cv: {
        summary: " An edited summary. ",
        bullets: [{ achievement_id: "missing", text: "Removed" }],
        skills: [],
      },
      facts: emptyFacts,
    });
    expect(cv.photo).toBeUndefined();
    expect(cv.sections).toEqual([
      { title: "Personal information", rows: [{ label: "Profile", paragraphs: ["An edited summary."] }] },
    ]);
  });
});
