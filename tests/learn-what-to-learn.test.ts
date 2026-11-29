import { describe, expect, it } from "vitest";
import { reportPrompt, sanitizeReport, type WhatToLearnRaw } from "@/lib/learn/what-to-learn";

const brief = {
  title: "Графичен дизайнер",
  company: "Studio",
  description: "Работим с Figma и печат.",
  skills: ["Figma", "Typography"],
  strengths: ["Figma"],
  gaps: ["Typography"],
};

describe("what to learn: the report", () => {
  it("drops empty items and repeats, cuts long texts, and keeps the order and the priority", () => {
    const raw: WhatToLearnRaw = {
      summary: "  Кратко.  ",
      learn: [
        { skill: "Typography", why: "Нужна е за печат.", priority: "first" },
        { skill: "typography", why: "Повторение.", priority: "later" },
        { skill: "   ", why: "Празно.", priority: "next" },
        { skill: "Color", why: "", priority: "next" },
        { skill: "Grids", why: "x".repeat(400), priority: "later" },
      ],
      tips: ["  Направи проект.  ", "", "Още един."],
    };
    const report = sanitizeReport(raw);
    expect(report.summary).toBe("Кратко.");
    expect(report.learn.map((item) => item.skill)).toEqual(["Typography", "Grids"]);
    expect(report.learn[0].priority).toBe("first");
    expect(report.learn[1].why).toHaveLength(240);
    expect(report.tips).toEqual(["Направи проект.", "Още един."]);
  });

  it("keeps at most 8 items and 4 tips", () => {
    const raw: WhatToLearnRaw = {
      summary: "x",
      learn: Array.from({ length: 12 }, (_, i) => ({ skill: `S${i}`, why: "w", priority: "next" as const })),
      tips: Array.from({ length: 6 }, (_, i) => `t${i}`),
    };
    const report = sanitizeReport(raw);
    expect(report.learn).toHaveLength(8);
    expect(report.tips).toHaveLength(4);
  });
});

describe("what to learn: the prompt", () => {
  it("names the language and separates what the person has from what they lack", () => {
    const { system, prompt } = reportPrompt(brief, "bg");
    expect(system).toContain("Write in Bulgarian.");
    expect(system).toContain("Do not invent requirements");
    expect(prompt).toContain("Job: Графичен дизайнер");
    expect(prompt).toContain("Already has: Figma");
    expect(prompt).toContain("Still lacks: Typography");
    expect(prompt).toContain("Job text:\nРаботим с Figma и печат.");
  });

  it("says so when the job names no skills or has no text", () => {
    const { prompt } = reportPrompt({ ...brief, skills: [], strengths: [], gaps: [], description: null, company: null }, "en");
    expect(prompt).toContain("The job names no specific skills.");
    expect(prompt).toContain("Already has: nothing from the list.");
    expect(prompt).not.toContain("Company:");
    expect(prompt).not.toContain("Job text:");
  });
});
