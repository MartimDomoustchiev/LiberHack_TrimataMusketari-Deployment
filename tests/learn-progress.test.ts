import { describe, expect, it } from "vitest";
import { parseLessonContent } from "@/lib/learn/content";
import { firstAvailableLessonId, lessonStates, nextLessonId, orderLessons, type LessonActivity, type PathLessonRow } from "@/lib/learn/progress";

const row = (id: string, stepPosition: number, sortOrder: number, chapterId: string | null = "c1", testOut = false): PathLessonRow =>
  ({ id, stepId: `s${stepPosition}`, stepPosition, sortOrder, chapterId, testOut });

const rows = [row("b", 1, 2), row("c", 2, 1, "c2"), row("a", 1, 1), row("d", 2, 2, "c2")];
const act = (entries: [string, Partial<LessonActivity>][]) =>
  new Map(entries.map(([id, a]) => [id, { attempted: false, perfect: false, read: false, ...a }]));

describe("lesson order and unlocking", () => {
  it("orders by step position, then lesson sort order", () => {
    expect(orderLessons(rows).map((r) => r.id)).toEqual(["a", "b", "c", "d"]);
    expect(nextLessonId(rows, "b")).toBe("c");
    expect(nextLessonId(rows, "d")).toBeNull();
    expect(nextLessonId(rows, "zzz")).toBeNull();
  });

  it("opens the first lesson, then each one after the previous is done", () => {
    let s = lessonStates(rows, new Map());
    expect(["a", "b", "c", "d"].map((id) => s.get(id)!.status)).toEqual(["available", "locked", "locked", "locked"]);
    s = lessonStates(rows, act([["a", { attempted: true, perfect: true }], ["b", { read: true }]]));
    expect(["a", "b", "c", "d"].map((id) => s.get(id)!.status)).toEqual(["done", "available", "locked", "locked"]);
    expect(s.get("a")!.perfect).toBe(true);
    expect(s.get("b")!.read).toBe(true);
    expect(firstAvailableLessonId(rows, s)).toBe("b");
  });

  it("keeps test-out lessons available, and a completed chapter unlocks the next one", () => {
    const withTestOut = [row("a", 1, 1, "c1", true), row("b", 1, 2, "c1", true), row("c", 2, 1, "c2")];
    let s = lessonStates(withTestOut, new Map());
    expect(["a", "b", "c"].map((id) => s.get(id)!.status)).toEqual(["available", "available", "locked"]);
    s = lessonStates(withTestOut, new Map(), { completedChapters: new Set(["c1"]) });
    expect(s.get("c")!.status).toBe("available");
  });
});

describe("parseLessonContent", () => {
  const good = {
    sections: [{ id: "s1", heading: "Flexbox", body: "Text.", speakable: "Text." }],
    sources: [{ openalexId: "W2037272049", title: "Web vs native", year: 2011, url: "https://doi.org/10.1145/1941487.1941504" }],
    concepts: [{ tag: "css-flexbox", label: "Flexbox", skill: "CSS" }],
    exercise: [
      { id: "q1", concept: "css-flexbox", kind: "choice", prompt: "Which?", options: ["a", "b", "c"], answer: 2, explain: "Because." },
      { id: "q2", concept: "css-flexbox", kind: "fill", prompt: "display: ___", options: ["flex", "grid"], answer: 0, explain: "" },
    ],
  };

  it("accepts well-formed content and normalizes concept skills", () => {
    expect(parseLessonContent(good)?.concepts[0].skill).toBe("css");
  });

  it("rejects malformed or inconsistent content", () => {
    expect(parseLessonContent(null)).toBeNull();
    expect(parseLessonContent({ ...good, exercise: [{ ...good.exercise[0], answer: 7 }] })).toBeNull();
    expect(parseLessonContent({ ...good, exercise: [{ ...good.exercise[1], prompt: "no blank" }] })).toBeNull();
    expect(parseLessonContent({ ...good, exercise: [good.exercise[0], { ...good.exercise[1], id: "q1" }] })).toBeNull();
    expect(parseLessonContent({ ...good, sources: [{ ...good.sources[0], openalexId: "X1" }] })).toBeNull();
  });
});
