import { createClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { loadPathCompatibility, loadPathView } from "@/app/path/path-data";
import {
  buildPathView, currentPathChapterId, isPathStepFinished, pathChapterState,
  type ChapterRow, type LessonRow, type StepRow,
} from "@/lib/learn/path-view";

vi.mock("server-only", () => ({}));

const chapters: ChapterRow[] = [
  { id: "chapter-2", sort_order: 2, job_level: "junior", title: "Build a site", goal: "Publish a site", test_out: false },
  { id: "chapter-1", sort_order: 1, job_level: "intern", title: "Web basics", goal: "Build a page", test_out: false },
];
const steps: StepRow[] = [
  { id: "step-3", chapter_id: "chapter-2", position: 3, title: "Deploy", description: "Deploy the site", done: false },
  { id: "step-2", chapter_id: "chapter-1", position: 2, title: "Styles", description: "Style the page", done: false },
  { id: "step-1", chapter_id: "chapter-1", position: 1, title: "Markup", description: "Structure the page", done: true },
];
const lessons: LessonRow[] = [
  { id: "lesson-2", step_id: "step-1", sort_order: 2, title: "Links" },
  { id: "lesson-4", step_id: "step-3", sort_order: 1, title: "Hosting" },
  { id: "lesson-1", step_id: "step-1", sort_order: 1, title: "Headings" },
  { id: "lesson-3", step_id: "step-2", sort_order: 1, title: "Selectors" },
];

function viewFor(overrides: Partial<Parameters<typeof buildPathView>[0]> = {}) {
  return buildPathView({ chapters, steps, lessons, attempts: [], progress: [], passedChapterIds: new Set(), ...overrides });
}

describe("learning path view", () => {
  it("groups owned path lessons under chapters and steps in order", () => {
    const view = viewFor({
      steps: [...steps, { ...steps[0], id: "unchaptered-step", chapter_id: null }],
      lessons: [...lessons, { ...lessons[0], id: "unchaptered-lesson", step_id: "unchaptered-step" }],
    })!;
    expect(view.chapters.map((chapter) => [chapter.id, chapter.steps.map((step) => [step.id, step.lessons.map((lesson) => lesson.id)])])).toEqual([
      ["chapter-1", [["step-1", ["lesson-1", "lesson-2"]], ["step-2", ["lesson-3"]]]],
      ["chapter-2", [["step-3", ["lesson-4"]]]],
    ]);
    expect(view.chapters[0].steps[0].done).toBe(true);
    expect(view.progress).toEqual({ done: 0, total: 4 });
    expect(view.nextLesson?.id).toBe("lesson-1");
  });

  it("counts attempted lessons once and preserves a perfect score across replays", () => {
    const view = viewFor({
      attempts: [
        { lesson_id: "lesson-1", correct: 3, total: 3 },
        { lesson_id: "lesson-1", correct: 2, total: 3 },
        { lesson_id: "lesson-2", correct: 0, total: 3 },
      ],
      progress: [{ lesson_id: "lesson-3", status: "read" }],
    })!;
    const items = view.chapters.flatMap((chapter) => chapter.steps.flatMap((step) => step.lessons));
    expect(items.map(({ status, perfect, read }) => ({ status, perfect, read }))).toEqual([
      { status: "done", perfect: true, read: false },
      { status: "done", perfect: false, read: false },
      { status: "available", perfect: false, read: true },
      { status: "locked", perfect: false, read: false },
    ]);
    expect(view.chapters.map((chapter) => chapter.progress)).toEqual([{ done: 2, total: 3 }, { done: 0, total: 1 }]);
    expect(view.progress).toEqual({ done: 2, total: 4 });
    expect(view.nextLesson).toEqual({ id: "lesson-3", title: "Selectors", stepTitle: "Styles", chapterTitle: "Web basics" });
  });

  it("unlocks every lesson in a test-out chapter and advances Continue past it after a pass", () => {
    const testOutChapters = [chapters[0], { ...chapters[1], test_out: true }];
    const before = viewFor({ chapters: testOutChapters })!;
    expect(before.chapters[0].steps[0].lessons.map((lesson) => lesson.status)).toEqual(["available", "available"]);
    expect(before.chapters[1].steps[0].lessons[0].status).toBe("locked");
    expect(before.nextLesson?.id).toBe("lesson-1");

    const after = viewFor({ chapters: testOutChapters, passedChapterIds: new Set(["chapter-1"]) })!;
    expect(after.chapters[0].skipped).toBe(true);
    expect(after.chapters[0].progress).toEqual({ done: 0, total: 3 });
    expect(after.chapters[1].steps[0].lessons[0].status).toBe("available");
    expect(after.nextLesson?.id).toBe("lesson-4");
  });

  it("has no Continue target after all exercises are attempted", () => {
    const view = viewFor({ attempts: lessons.map(({ id }) => ({ lesson_id: id, correct: 1, total: 2 })) })!;
    expect(view.nextLesson).toBeNull();
    expect(view.progress).toEqual({ done: 4, total: 4 });
  });

  it("keeps chapters and steps with no lessons and tolerates empty progress", () => {
    const view = viewFor({ steps: [steps[2]], lessons: [] })!;
    expect(view.chapters[0].steps[0].lessons).toEqual([]);
    expect(view.chapters[1].steps).toEqual([]);
    expect(view.chapters.map((chapter) => chapter.progress)).toEqual([{ done: 0, total: 0 }, { done: 0, total: 0 }]);
    expect(view.progress).toEqual({ done: 0, total: 0 });
    expect(view.nextLesson).toBeNull();
  });

  it("detects a legacy path by the absence of chapters", () => {
    expect(viewFor({ chapters: [] })).toBeNull();
  });
});

describe("path chapter defaults", () => {
  it("locates Continue by lesson ID even when chapters have the same title", () => {
    const view = viewFor({
      chapters: chapters.map((chapter) => ({ ...chapter, title: "Web basics" })),
      attempts: lessons.filter(({ id }) => id !== "lesson-4").map(({ id }) => ({ lesson_id: id, correct: 1, total: 2 })),
    })!;
    const currentId = currentPathChapterId(view);
    expect(currentId).toBe("chapter-2");
    expect(view.chapters.map((chapter) => pathChapterState(chapter, currentId))).toEqual(["done", "current"]);
  });

  it("distinguishes skipped chapters, current work, and upcoming chapters", () => {
    const view = viewFor({
      chapters: [...chapters, { ...chapters[0], id: "chapter-3", sort_order: 3 }]
        .map((chapter) => ({ ...chapter, test_out: chapter.id === "chapter-1" })),
      passedChapterIds: new Set(["chapter-1"]),
    })!;
    const currentId = currentPathChapterId(view);
    expect(currentId).toBe("chapter-2");
    expect(view.chapters.map((chapter) => pathChapterState(chapter, currentId))).toEqual(["skipped", "current", "upcoming"]);
  });

  it("summarizes a step only after all of its lessons are done", () => {
    const recordedAsDone = viewFor()!.chapters[0].steps[0];
    expect(isPathStepFinished(recordedAsDone)).toBe(false);
    const done = viewFor({
      attempts: lessons.map(({ id }) => ({ lesson_id: id, correct: 1, total: 2 })),
    })!.chapters[0].steps[1];
    expect(done.done).toBe(false);
    expect(isPathStepFinished(done)).toBe(true);
  });
});

function fakeClient(fetch: typeof globalThis.fetch) {
  return createClient("https://supabase.example.test", "test-key", { global: { fetch } });
}

describe("learning path reads", () => {
  it.each(["PGRST205", "42P01", "PGRST202", "42883"])("falls back before the migration (%s)", async (code) => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (input) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/rest/v1/path_chapters");
      expect(url.searchParams.get("user_id")).toBe("eq.learner");
      expect(url.searchParams.get("path_id")).toBe("eq.path");
      return Response.json({ code, message: "Schema unavailable" }, { status: 404 });
    });
    expect(await loadPathView(fakeClient(fetch), "learner", "path")).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("scores the selected target using the learner's highest normalized skill level", async () => {
    const client = fakeClient(async (input) => {
      const url = new URL(String(input));
      switch (url.pathname) {
        case "/rest/v1/paths":
          expect(url.searchParams.get("user_id")).toBe("eq.learner");
          return Response.json([{ target_job_id: "target" }]);
        case "/rest/v1/job_profiles":
          expect(url.searchParams.get("id")).toBe("eq.target");
          return Response.json([{
            id: "target", title: "Web developer", job_source: "role", job_level: "junior",
            company: null, city: null, url: null,
            requirements: [{ skill: " CSS ", label: "CSS", minLevel: 50, weight: 3 }],
          }]);
        case "/rest/v1/skill_evidence":
          expect(url.searchParams.get("user_id")).toBe("eq.learner");
          return Response.json([
            { skill: "css", skill_level: "25", evidence_source: "lesson", ref_id: null },
            { skill: "CSS", skill_level: 15, evidence_source: "lesson", ref_id: null },
          ]);
        default:
          throw new Error(`Unexpected table ${url.pathname}`);
      }
    });
    expect(await loadPathCompatibility(client, "learner", "path")).toMatchObject({
      percent: 50,
      gaps: [{ skill: "css", have: 25, need: 50 }],
    });
  });
});
