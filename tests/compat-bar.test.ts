import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CompatBar, type CompatBarLabels } from "@/components/career/compat-bar";
import { compatibility } from "@/lib/compat/engine";
import { normalizeSkill, type Compat, type JobProfile, type SkillKey } from "@/lib/compat/contracts-shim";
import { compatEn } from "@/lib/i18n/career/compat";

const labels: CompatBarLabels = compatEn.bar;
const k = normalizeSkill;
const render = (props: Parameters<typeof CompatBar>[0]) => renderToStaticMarkup(createElement(CompatBar, props));
const req = (skill: string, weight: 1 | 2 | 3, minLevel: number) => ({ skill: k(skill), label: skill, weight, minLevel });

const compat: Compat = {
  percent: 67,
  strengths: ["react", "css", "git", "html"].map((s) => ({ skill: k(s), label: s.toUpperCase(), level: 60 })),
  gaps: ["sql", "docker", "linux", "aws"].map((s) => ({ skill: k(s), label: s.toUpperCase(), have: 0, need: 50, weight: 2 })),
};

describe("CompatBar", () => {
  it("renders nothing for a job without requirements (no 0% bar)", () => {
    expect(render({ compat: null, labels })).toBe("");
    // a caller that forgets the null check: the engine's answer for a job without requirements has no strengths and no gaps
    const empty = compatibility(new Map<SkillKey, number>([[k("react"), 60]]), { requirements: [] });
    expect(empty.percent).toBe(0);
    expect(render({ compat: empty, labels })).toBe("");
  });

  it("shows the % as an accessible meter with a text label", () => {
    const html = render({ compat, labels });
    expect(html).toContain('role="meter"');
    expect(html).toContain('aria-valuenow="67"');
    expect(html).toContain('aria-valuemin="0"');
    expect(html).toContain('aria-valuemax="100"');
    expect(html).toContain('aria-valuetext="67%"');
    expect(html).toContain(`aria-label="${labels.title}"`);
    expect(html).toContain("67");
  });

  it("clamps a wrong percentage into 0-100", () => {
    expect(render({ compat: { ...compat, percent: 250 }, labels })).toContain('aria-valuenow="100"');
    expect(render({ compat: { ...compat, percent: -5 }, labels })).toContain('aria-valuenow="0"');
    expect(render({ compat: { ...compat, percent: NaN }, labels })).toContain('aria-valuenow="0"');
  });

  it("lists the top 3 strengths and the top 3 gaps by default", () => {
    const html = render({ compat, labels });
    for (const shown of ["REACT", "CSS", "GIT", "SQL", "DOCKER", "LINUX"]) expect(html).toContain(shown);
    for (const hidden of ["HTML", "AWS"]) expect(html).not.toContain(hidden);
  });

  it("honours maxGaps", () => {
    const html = render({ compat, labels, maxGaps: 1 });
    expect(html).toContain("SQL");
    expect(html).not.toContain("DOCKER");
  });

  it("shows the +N% line only for a rise", () => {
    expect(render({ compat, labels, sinceStart: 12 })).toContain("+12% since you started");
    expect(render({ compat, labels, sinceStart: 0 })).not.toContain("since you started");
    expect(render({ compat, labels, sinceStart: null })).not.toContain("since you started");
    expect(render({ compat, labels, sinceStart: -3 })).not.toContain("since you started");
  });

  it("says so when there are no strengths yet, and shows evidence notes", () => {
    const none: Compat = { percent: 0, strengths: [], gaps: compat.gaps };
    expect(render({ compat: none, labels })).toContain(labels.noStrengths);
    const html = render({ compat, labels, strengthNotes: { [k("react")]: "From LinkedIn" } });
    expect(html).toContain("From LinkedIn");
  });

  it("a note is read as an own property only: a skill named like a property of Object gets no note and does not crash the render", () => {
    // strengthNotes?.[skill] on a plain object would give Object's `constructor` function, which React refuses as a child
    const odd: Compat = { percent: 50, strengths: [{ skill: "constructor" as SkillKey, label: "Constructor", level: 60 }, { skill: "__proto__" as SkillKey, label: "Proto", level: 60 }], gaps: [] };
    // React does not throw for a function child, it logs "Functions are not valid as a React child": so watch the console too
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const html = render({ compat: odd, labels, strengthNotes: {} });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    expect(html).toContain("Constructor");
    expect(html).toContain("Proto");
    expect(render({ compat: odd, labels, strengthNotes: { constructor: "Own note" } })).toContain("Own note");
  });

  it("works with a real engine result", () => {
    const job: Pick<JobProfile, "requirements"> = { requirements: [req("react", 3, 50), req("sql", 3, 50)] };
    const c = compatibility(new Map<SkillKey, number>([[k("react"), 60]]), job);
    const html = render({ compat: c, labels });
    expect(html).toContain('aria-valuenow="50"');
  });

  it("escapes text that came from a scraper or a model", () => {
    const html = render({ compat: { percent: 10, strengths: [], gaps: [{ skill: k("x"), label: "<img src=x onerror=alert(1)>", have: 0, need: 50, weight: 2 }] }, labels });
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img");
  });
});
