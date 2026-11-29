import { describe, expect, it } from "vitest";
import { chooseToday, lastSevenDays, pathPercent, weekDots } from "@/lib/home/today";

const lesson = { id: "l1", title: "Contrast", stepTitle: "Balance", chapterTitle: "Design basics" };

describe("the Today card", () => {
  it("offers the lesson in progress first", () => {
    expect(chooseToday({ hasPath: true, nextLesson: lesson, done: 3, total: 10 })).toEqual({ kind: "lesson", lesson, done: 3, total: 10 });
  });

  it("invites a person without a path to choose a goal", () => {
    expect(chooseToday({ hasPath: false, nextLesson: null, done: 0, total: 0 })).toEqual({ kind: "start" });
  });

  it("says the person is up to date when the path has nothing left", () => {
    expect(chooseToday({ hasPath: true, nextLesson: null, done: 10, total: 10 })).toEqual({ kind: "caught-up" });
  });
});

describe("the week row and the goal", () => {
  it("lists the last seven days with today last, and marks the days that were played", () => {
    const now = new Date("2026-11-29T12:00:00Z");
    const days = lastSevenDays(now, (d) => d.toISOString().slice(0, 10));
    expect(days).toEqual(["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29"]);
    expect(weekDots(new Set(["2026-11-24", "2026-11-29", "2026-10-01"]), days)).toEqual([false, true, false, false, false, false, true]);
  });

  it("rounds the path percent and keeps it between 0 and 100", () => {
    expect(pathPercent(1, 3)).toBe(33);
    expect(pathPercent(0, 0)).toBe(0);
    expect(pathPercent(12, 10)).toBe(100);
  });
});
