import { describe, expect, it, vi } from "vitest";
import { calculateProgress, type ProgressData } from "@/lib/learn/game-progress";
// Load the real module through Vitest. Its type-only @/features imports use the app's tsconfig.
const { calculateProgress: calculatePhoneProgress } = await vi.importActual<{
  calculateProgress: typeof calculateProgress;
}>("../mobile/src/lib/progress.ts");

const attempt = (lesson_id: string, created_at: string, xp: number, correct = 4, total = 4) =>
  ({ lesson_id, correct, total, xp, created_at });

const empty = { steps: [], achievements: [], endorsements: [], applications: [] };
const mixed: ProgressData = {
  steps: [{ done: true }, { done: false }, { done: true }],
  achievements: [{ achieved_on: "2026-03-28" }, { achieved_on: "2026-03-29" }],
  endorsements: [{ created_at: "2026-03-29T21:01:00Z" }],
  applications: [
    { status: "applied", created_at: "2026-03-27T21:59:59Z" },
    { status: "withdrawn", created_at: "2026-03-29T21:05:00Z" },
  ],
  quiz: {
    lessons: [
      { id: "bg", step_id: "step", lesson_no: 1 },
      { id: "en", step_id: "step", lesson_no: 1 },
    ],
    attempts: [
      attempt("bg", "2026-03-28T22:01:00Z", 15),
      attempt("en", "2026-03-29T20:59:59Z", 5),
      attempt("another", "2026-03-29T21:05:00Z", 0, 0, 0),
    ],
  },
  learn: {
    attempts: [
      attempt("bg", "2026-03-29T21:00:00Z", 20),
      attempt("bg", "2026-03-29T21:15:00Z", 12, 3),
      attempt("next", "2026-03-29T22:00:00Z", 25),
    ],
  },
};

const cases = [
  { name: "empty account", data: empty, now: "2026-01-01T00:00:00Z" },
  { name: "legacy path before the quiz migration", data: { ...empty, steps: [{ done: true }], quiz: null }, now: "2026-03-29T11:00:00Z" },
  { name: "replays, translated quiz lessons, and a Sofia week starting after DST", data: mixed, now: "2026-03-30T00:00:00Z" },
  { name: "the last moment of the previous Sofia week", data: mixed, now: "2026-03-29T20:59:59Z" },
  { name: "yesterday's streak after a Sofia day without activity", data: { ...empty, learn: mixed.learn }, now: "2026-03-30T21:00:00Z" },
];

describe("web and phone game progress", () => {
  it.each(cases)("agrees on $name", ({ data, now }) => {
    expect(calculateProgress(data, new Date(now))).toEqual(calculatePhoneProgress(data, new Date(now)));
  });
});
