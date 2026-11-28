import { describe, expect, it } from "vitest";
import { buildPathView, type ChapterRow, type LessonRow, type StepRow } from "@/lib/learn/path-view";
import { firstAvailableLessonId, lessonStates, orderLessons, type LessonActivity, type PathLessonRow } from "@/lib/learn/progress";
import { buildLearnView } from "../mobile/src/features/learn/model";
import * as phone from "../mobile/src/features/learn/progress";

// The phone app cannot import from src/, so mobile/src/features/learn/{progress,model}.ts hold copies of the website's lock
// rules and chapter view. The server enforces the locks when a lesson is opened; if the copies drift, the app would show a
// lesson as open that the server then refuses (or the reverse). This runs both on the same generated paths.

/** A small seeded random generator, so a failure can be reproduced from its case number. */
function random(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  return {
    int: (max: number) => Math.floor(next() * max),
    chance: (p: number) => next() < p,
    id: () => Math.floor(next() * 2 ** 32).toString(16).padStart(8, "0") + "-" + Math.floor(next() * 2 ** 32).toString(16).padStart(8, "0"),
  };
}

function generatedPath(seed: number) {
  const r = random(seed);
  const chapters: ChapterRow[] = Array.from({ length: 1 + r.int(4) }, (_, i) => ({
    id: r.id(), sort_order: r.chance(0.2) ? 1 : i + 1, job_level: (["intern", "junior", "mid", "senior"] as const)[r.int(4)],
    title: `Chapter ${i}`, goal: "", test_out: r.chance(0.3),
  }));
  const steps: StepRow[] = [];
  const lessons: LessonRow[] = [];
  let position = 0;
  for (const chapter of chapters) {
    for (let i = 0, n = r.int(4); i < n; i++) {
      const step: StepRow = {
        id: r.id(), chapter_id: r.chance(0.1) ? null : chapter.id, position: r.chance(0.15) ? position : ++position,
        title: `Step ${i}`, description: "", done: r.chance(0.3),
      };
      steps.push(step);
      for (let j = 0, m = r.int(5); j < m; j++) lessons.push({ id: r.id(), step_id: step.id, sort_order: r.chance(0.2) ? 1 : j + 1, title: `Lesson ${j}` });
    }
  }
  const attempts = lessons.filter(() => r.chance(0.4)).flatMap(({ id }) => {
    const total = 3 + r.int(4);
    // some lessons were played twice, once imperfectly and once perfectly
    return r.chance(0.2) ? [{ lesson_id: id, correct: 1, total }, { lesson_id: id, correct: total, total }] : [{ lesson_id: id, correct: r.int(total + 1), total }];
  });
  const progress = lessons.filter(() => r.chance(0.3)).map(({ id }) => ({ lesson_id: id, status: (["read", "done", "started"] as const)[r.int(3)] }));
  const passedChapterIds = chapters.filter(() => r.chance(0.3)).map(({ id }) => id);
  return { chapters, steps, lessons, attempts, progress, passedChapterIds };
}

describe("the phone app's chapter view matches the website's", () => {
  it("builds the same view for 400 generated paths", () => {
    for (let seed = 1; seed <= 400; seed++) {
      const path = generatedPath(seed);
      const website = buildPathView({ ...path, passedChapterIds: new Set(path.passedChapterIds) });
      expect(buildLearnView(path), `seed ${seed}`).toEqual(website);
    }
  });

  it("a path with no chapters is null on both sides (v2 path: the quiz map stays)", () => {
    const empty = { chapters: [], steps: [], lessons: [], attempts: [], progress: [], passedChapterIds: [] };
    expect(buildLearnView(empty)).toBeNull();
    expect(buildPathView({ ...empty, passedChapterIds: new Set() })).toBeNull();
  });
});

describe("the phone app's lock rules match the website's", () => {
  it("orders, unlocks and picks Continue the same way for 400 generated lesson lists", () => {
    for (let seed = 1; seed <= 400; seed++) {
      const r = random(seed * 7919);
      const rows: PathLessonRow[] = Array.from({ length: r.int(14) }, () => ({
        id: r.id(), stepId: r.id(), stepPosition: r.int(5), sortOrder: r.int(4),
        chapterId: r.chance(0.15) ? null : `c${r.int(3)}`, testOut: r.chance(0.2),
      }));
      const activity = new Map<string, LessonActivity>(rows.filter(() => r.chance(0.4))
        .map(({ id }) => [id, { attempted: r.chance(0.8), perfect: r.chance(0.5), read: r.chance(0.5) }]));
      const completedChapters = new Set(["c0", "c1", "c2"].filter(() => r.chance(0.3)));

      expect(phone.orderLessons(rows), `order, seed ${seed}`).toEqual(orderLessons(rows));
      const states = lessonStates(rows, activity, { completedChapters });
      const phoneStates = phone.lessonStates(rows, activity, { completedChapters });
      expect([...phoneStates], `states, seed ${seed}`).toEqual([...states]);
      expect(phone.firstAvailableLessonId(rows, phoneStates), `continue, seed ${seed}`).toBe(firstAvailableLessonId(rows, states));
    }
  });

  it("without completed chapters (the option left out) it still agrees", () => {
    const rows: PathLessonRow[] = [
      { id: "a", stepId: "s1", stepPosition: 1, sortOrder: 1, chapterId: "c1", testOut: false },
      { id: "b", stepId: "s1", stepPosition: 1, sortOrder: 2, chapterId: "c1", testOut: false },
      { id: "c", stepId: "s2", stepPosition: 2, sortOrder: 1, chapterId: "c2", testOut: true },
    ];
    const activity = new Map<string, LessonActivity>([["a", { attempted: true, perfect: false, read: true }]]);
    expect([...phone.lessonStates(rows, activity)]).toEqual([...lessonStates(rows, activity)]);
  });
});
