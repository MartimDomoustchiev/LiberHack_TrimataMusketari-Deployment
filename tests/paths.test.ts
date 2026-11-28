import { describe, expect, it } from "vitest";
import { stepCoversSkill, stepLang, stepsToTranslate } from "@/lib/paths";

describe("stepLang", () => {
  it("tells Bulgarian from English by the letters", () => {
    expect(stepLang({ title: "Научи основите", description: "Избери един курс за начинаещи." })).toBe("bg");
    expect(stepLang({ title: "Learn the core basics", description: "Pick one beginner course." })).toBe("en");
  });
  it("calls mixed text that is mostly Bulgarian Bulgarian, as for a step added from a listing", () => {
    expect(stepLang({ title: "Научи HTML", description: "" })).toBe("bg");
    expect(stepLang({ title: "Научи HTML и CSS", description: "" })).toBe("bg");
    expect(stepLang({ title: "Да CSS", description: "" })).toBe("bg"); // exactly 40% Cyrillic
  });
  it.each(["HTML", "CSS", "Python", "Figma", "Node.js", "HTML5", "ABCDEFGHIJKLM", "abcdefghijkl"])(
    "treats the standalone token %j as language-neutral",
    (title) => expect(stepLang({ title, description: "" })).toBeNull(),
  );
  it.each(["Learn the basics of Python", "Build a portfolio", "LEARN PYTHON", "Communication"])(
    "counts %j as English",
    (title) => expect(stepLang({ title, description: "" })).toBe("en"),
  );
  it("uses the description when a neutral title has English prose", () => {
    expect(stepLang({ title: "Python", description: "Start with a beginner project." })).toBe("en");
  });
  it("is unknown when it cannot tell", () => {
    expect(stepLang({ title: "UI", description: "" })).toBeNull(); // too short
    expect(stepLang({ title: "123", description: "" })).toBeNull();
    expect(stepLang({ title: "Научи Figma и Photoshop", description: "" })).toBeNull(); // mixed, mostly Latin
  });
});

describe("stepsToTranslate", () => {
  const steps = [
    { id: "1", title: "Learn the basics", description: "" },
    { id: "2", title: "Научи HTML", description: "" },
    { id: "3", title: "UI", description: "" },
    { id: "4", title: "HTML", description: "" },
    { id: "5", title: "Python", description: "" },
  ];
  it("keeps only the steps clearly in another language", () => {
    expect(stepsToTranslate(steps, "bg").map((s) => s.id)).toEqual(["1"]);
    expect(stepsToTranslate(steps, "en").map((s) => s.id)).toEqual(["2"]);
  });
});

describe("stepCoversSkill", () => {
  it.each([
    ["Learn Python", "Python"],
    ["Научи Python", "Python"],
    ["Упражнения по (PYTHON)", " pYtHoN "],
    ["Научи Python програмиране", "Python"],
    ["Python", "Python програмиране"],
    ["Научи Питон", "Python"],
    ["Python", "Питон"],
    ["Learn React.js basics", "ReactJS"],
    ["Първи проект с JS", "JavaScript"],
    ["Practice public-speaking today", "Public speaking"],
    ["Научи работа в екип", "Работа в екип"],
    ["Learn C++ and C#", "C++"],
  ])("finds %j covers %j", (title, skill) => {
    expect(stepCoversSkill(title, skill)).toBe(true);
  });

  it.each([
    ["Learn Python", "SQL"],
    ["Learn JavaScript", "Java"],
    ["Learn HTML5", "HTML"],
    ["Learn C++", "C"],
    ["Learn C#", "C++"],
    ["Learn public and persuasive speaking", "Public speaking"],
    ["Learn Python", ""],
  ])("finds %j leaves %j uncovered", (title, skill) => {
    expect(stepCoversSkill(title, skill)).toBe(false);
  });
});
