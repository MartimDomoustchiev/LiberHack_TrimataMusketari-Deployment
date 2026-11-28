import { describe, expect, it, vi } from "vitest";
import { loadInterviewMaterials, type InterviewReader, type OwnedChapter } from "@/lib/coach/interview-server";

vi.mock("server-only", () => ({}));

const chapter: OwnedChapter = {
  id: "chapter", path_id: "path", title: "Delivery", goal: "Ship a change", job_level: "junior",
  test_out: false, paths: { dream: "Frontend developer", target_job_id: null },
};

function lesson(index: number, skill: string, lang = "en") {
  return {
    id: `${lang}-lesson-${index}`, step_id: `step-${Math.floor(index / 6)}`, sort_order: index % 6 + 1,
    title: `${lang} lesson ${index}`, lang, concepts: [{ skill }], saved_concepts: [],
  };
}

function context(lessons: ReturnType<typeof lesson>[]) {
  const query = {
    select: () => query, eq: () => query, in: () => query, order: () => query,
    returns: async () => ({ data: lessons, error: null }),
  };
  return { userId: "learner", supabase: { from: () => query } } as unknown as InterviewReader;
}

describe("interview materials for a generated chapter", () => {
  it("caps lesson links and scored skills, accounting for all 20 steps when choosing the skills", async () => {
    const steps = Array.from({ length: 20 }, (_, i) => ({ id: `step-${i}`, done: true }));
    const lessons = Array.from({ length: 120 }, (_, i) => lesson(i, i < 48 ? `rare-${i}` : `frequent-${i % 12}`));
    const materials = await loadInterviewMaterials(context(lessons), chapter, steps, "en");
    expect(materials?.lessons).toHaveLength(36);
    expect(materials?.skills).toEqual(Array.from({ length: 12 }, (_, i) => `frequent-${i}`));
    expect(new Set(materials?.lessons.flatMap(({ skills }) => skills))).toEqual(new Set(materials?.skills));
    expect(materials?.lessons.every(({ id }) => lessons.some((lesson) => lesson.id === id))).toBe(true);
  });

  it("still prefers the interview language and keeps the links for small chapters", async () => {
    const lessons = [lesson(0, "CSS"), lesson(0, "CSS", "bg"), lesson(1, "React")];
    const materials = await loadInterviewMaterials(context(lessons), chapter, [{ id: "step-0", done: true }], "bg");
    expect(materials?.skills).toEqual(["css", "react"]);
    expect(materials?.lessons.map(({ id }) => id)).toEqual(["bg-lesson-0", "en-lesson-1"]);
  });
});
