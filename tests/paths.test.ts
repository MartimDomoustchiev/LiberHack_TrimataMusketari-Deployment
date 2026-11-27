import { describe, expect, it } from "vitest";
import { stepLang, stepsToTranslate } from "@/lib/paths";

describe("stepLang", () => {
  it("tells Bulgarian from English by the letters", () => {
    expect(stepLang({ title: "Научи основите", description: "Избери един курс за начинаещи." })).toBe("bg");
    expect(stepLang({ title: "Learn the core basics", description: "Pick one beginner course." })).toBe("en");
  });
  it("calls mixed text that is mostly Bulgarian Bulgarian, as for a step added from a listing", () => {
    expect(stepLang({ title: "Научи HTML", description: "" })).toBe("bg");
  });
  it("is unknown when it cannot tell", () => {
    expect(stepLang({ title: "HTML", description: "" })).toBe("en"); // plain Latin, 4 letters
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
  ];
  it("keeps only the steps clearly in another language", () => {
    expect(stepsToTranslate(steps, "bg").map((s) => s.id)).toEqual(["1"]);
    expect(stepsToTranslate(steps, "en").map((s) => s.id)).toEqual(["2"]);
  });
});
