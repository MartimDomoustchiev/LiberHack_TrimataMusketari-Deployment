import { describe, expect, it } from "vitest";
import { buildGameMap } from "@/lib/learn/game-map";
import { buildPathView, type AttemptRow, type ChapterRow, type LessonRow, type StepRow } from "@/lib/learn/path-view";

const chapter: ChapterRow = { id: "chapter", sort_order: 1, job_level: "intern", title: "Basics", goal: "", test_out: false };
const step: StepRow = { id: "step", chapter_id: chapter.id, position: 1, title: "Practise", description: "", done: false };
const lessons: LessonRow[] = ["one", "two", "three"].map((id, i) => ({ id, step_id: step.id, sort_order: i + 1, title: id }));

function makeMap({ testOut = false, steps = [step], attempts = [] as AttemptRow[], passed = false } = {}) {
  const passedChapterIds = new Set(passed ? [chapter.id] : []);
  const view = buildPathView({
    chapters: [{ ...chapter, test_out: testOut }], steps, lessons, attempts,
    progress: [{ lesson_id: "two", status: "read" }], passedChapterIds,
  })!;
  return buildGameMap(view, attempts, passedChapterIds);
}

describe("learning map stops", () => {
  it("uses the best percentage for stars and points to the next available lesson", () => {
    const map = makeMap({ attempts: [
      { lesson_id: "one", correct: 4, total: 5 },
      { lesson_id: "one", correct: 7, total: 10 },
    ] });
    expect(map.chapters[0].steps[0].lessons).toMatchObject([
      { state: "done", stars: 2 },
      { state: "current", stars: 0, read: true },
      { state: "locked", stars: 0 },
    ]);
    expect(map.targetId).toBe("map-lesson-two");
    expect(map.chapters[0].interview.state).toBe("locked");
  });

  it("finds the ready interview when every lesson and step is complete", () => {
    const map = makeMap({
      steps: [{ ...step, done: true }],
      attempts: lessons.map(({ id }, index) => ({ lesson_id: id, correct: 5 - index, total: 5 })),
    });
    expect(map.chapters[0].steps[0].lessons.map((lesson) => lesson.stars)).toEqual([3, 2, 1]);
    expect(map.chapters[0].interview.state).toBe("ready");
    expect(map.targetId).toBe("map-interview-chapter");
  });

  it("honours test-out and passed interviews and keeps an ordinary chapter without steps locked", () => {
    expect(makeMap({ testOut: true }).chapters[0].interview.state).toBe("ready");
    expect(makeMap({ passed: true }).chapters[0].interview.state).toBe("passed");
    expect(makeMap({ steps: [] }).chapters[0].interview.state).toBe("locked");
  });
});
