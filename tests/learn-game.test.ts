import { describe, expect, it } from "vitest";
import type { ExerciseQuestion, LessonSection } from "@/lib/contracts";
import {
  bestStars, buildLevelPlan, careerTheme, fillParts, playerStats, reasonFor, regionFor, reminderFor, sofiaDay, starsFor,
  teachingSection, trailX,
} from "@/lib/learn/game";

const section = (id: string, heading: string, body: string): LessonSection => ({ id, heading, body, speakable: body });
const q = (id: string, prompt: string, options: string[], answer: number, explain: string, kind: ExerciseQuestion["kind"] = "choice"): ExerciseQuestion =>
  ({ id, kind, prompt, options, answer, explain, concept: "c" });

const sections = [
  section("s1", "Why teams use feature branches", "A feature branch keeps unfinished work away from the main branch so teammates are not blocked."),
  section("s2", "Creating and naming a branch", "Update main first, then create a branch with a short descriptive name such as password-reset."),
  section("s3", "Committing and pushing", "Commit small steps with clear messages and push the branch to the remote repository."),
  section("s4", "Pull requests and review", "Open a pull request; reviewers comment, you push fixes, then the branch is merged."),
];
const exercise = [
  q("q1", "Why do teams create a separate branch for each feature?", ["To keep unfinished work away from main", "To delete history", "To skip review"], 0, "Unfinished work stays off the main branch."),
  q("q2", "Which branch name is best for a password reset page?", ["stuff", "password-reset", "x"], 1, "A short descriptive name explains the branch."),
  q("q3", "A reviewer asks for a change in your pull request. What do you do?", ["Push fixes to the branch", "Delete the repository"], 0, "You push fixes; the pull request updates."),
  q("q4", "Bananas are yellow.", ["True", "False"], 0, "Unrelated fruit fact.", "truefalse"),
];

describe("the level plan", () => {
  it("puts each question right after the section that teaches it", () => {
    expect(teachingSection(exercise[0], sections)).toBe(0);
    expect(teachingSection(exercise[1], sections)).toBe(1);
    expect(teachingSection(exercise[2], sections)).toBe(3);
    expect(buildLevelPlan(sections, exercise)).toEqual([
      { kind: "learn", section: 0 }, { kind: "question", question: 0 },
      { kind: "learn", section: 1 }, { kind: "question", question: 1 },
      { kind: "learn", section: 2 },
      { kind: "learn", section: 3 }, { kind: "question", question: 2 },
      { kind: "question", question: 3 },
    ]);
  });

  it("asks a question that matches nothing in the final round, after every section", () => {
    expect(teachingSection(exercise[3], sections)).toBe(-1);
    const plan = buildLevelPlan(sections, exercise);
    expect(plan.at(-1)).toEqual({ kind: "question", question: 3 });
  });

  it("never asks a question before the section it matches, and shows everything exactly once", () => {
    const plan = buildLevelPlan(sections, exercise);
    expect(plan.filter((s) => s.kind === "learn").map((s) => s.kind === "learn" && s.section)).toEqual([0, 1, 2, 3]);
    expect(plan.filter((s) => s.kind === "question").map((s) => s.kind === "question" && s.question).sort()).toEqual([0, 1, 2, 3]);
    plan.forEach((step, i) => {
      if (step.kind !== "question") return;
      const taught = teachingSection(exercise[step.question], sections);
      const learnedAt = plan.findIndex((s) => s.kind === "learn" && s.section === Math.max(0, taught));
      expect(learnedAt).toBeLessThan(i);
    });
  });

  it("gives a tie to the later section, so the question never comes too early", () => {
    const twin = [section("a", "Branch", "branch merge"), section("b", "Branch", "branch merge")];
    expect(teachingSection(q("t", "branch merge?", ["branch merge"], 0, ""), twin)).toBe(1);
  });

  it("works with Bulgarian text", () => {
    const bg = [section("s1", "Семантичен HTML", "Елементът main съдържа основното съдържание на страницата."), section("s2", "Формуляри", "Етикетът label се свързва с полето чрез атрибута for.")];
    expect(teachingSection(q("b1", "Основното съдържание се поставя в елемента ___.", ["main", "div"], 0, "Елементът main е за основното съдържание.", "fill"), bg)).toBe(0);
    expect(teachingSection(q("b2", "Как се свързва label с поле?", ["С атрибута for", "Никак"], 0, "Атрибутът for свързва етикета с полето."), bg)).toBe(1);
  });

  it("shows a fill-in as a sentence with a gap only when there is exactly one gap", () => {
    expect(fillParts({ kind: "fill", prompt: "Update your ___ branch first." })).toEqual(["Update your ", " branch first."]);
    expect(fillParts({ kind: "fill", prompt: "No gap here" })).toBeNull();
    expect(fillParts({ kind: "fill", prompt: "___ and ___" })).toBeNull();
    expect(fillParts({ kind: "choice", prompt: "Pick ___" })).toBeNull();
  });
});

describe("stars", () => {
  it("3 for no mistakes, 2 for two thirds or more, 1 for a finished level, 0 for nothing", () => {
    expect(starsFor(6, 6)).toBe(3);
    expect(starsFor(4, 6)).toBe(2);
    expect(starsFor(5, 6)).toBe(2);
    expect(starsFor(3, 6)).toBe(1);
    expect(starsFor(0, 6)).toBe(1);
    expect(starsFor(0, 0)).toBe(0);
  });

  it("keeps the best result of every lesson", () => {
    const best = bestStars([
      { lesson_id: "a", correct: 3, total: 6 }, { lesson_id: "a", correct: 6, total: 6 }, { lesson_id: "a", correct: 4, total: 6 },
      { lesson_id: "b", correct: 4, total: 6 },
    ]);
    expect(best.get("a")).toBe(3);
    expect(best.get("b")).toBe(2);
    expect(best.has("c")).toBe(false);
  });
});

describe("player stats", () => {
  const now = new Date("2026-11-28T20:00:00Z"); // 22:00 in Sofia

  it("counts the streak in Sofia days, and keeps yesterday's streak alive before today's first level", () => {
    const days = ["2026-11-26T09:00:00Z", "2026-11-27T09:00:00Z", "2026-11-28T09:00:00Z"];
    expect(playerStats(days.map((d) => ({ xp: 10, created_at: d })), now)).toEqual({ xp: 30, todayXp: 10, streak: 3, playedToday: true });
    expect(playerStats(days.slice(0, 2).map((d) => ({ xp: 10, created_at: d })), now).streak).toBe(2);
    expect(playerStats([{ xp: 10, created_at: "2026-11-25T09:00:00Z" }], now).streak).toBe(0);
  });

  it("uses Sofia's calendar day, not UTC's", () => {
    expect(sofiaDay("2026-11-28T22:30:00Z")).toBe("2026-11-29");
    const late = playerStats([{ xp: 5, created_at: "2026-11-28T22:30:00Z" }], new Date("2026-11-28T23:00:00Z"));
    expect(late).toMatchObject({ todayXp: 5, streak: 1, playedToday: true });
  });

  it("ignores missing or negative XP", () => {
    expect(playerStats([{ xp: null, created_at: "2026-11-28T09:00:00Z" }, { xp: -4, created_at: "2026-11-28T10:00:00Z" }], now).xp).toBe(0);
  });
});

describe("the world", () => {
  it("dresses the fox like the phone app does", () => {
    expect(careerTheme("Frontend developer")).toBe("tech");
    expect(careerTheme("Графичен дизайнер")).toBe("design");
    expect(careerTheme("Медицинска сестра")).toBe("health");
    expect(careerTheme("Астронавт")).toBe("general");
  });

  it("cycles through regions and keeps the trail inside its lane", () => {
    expect(regionFor(0)).toBe(regionFor(4));
    expect(regionFor(-1)).toBe(regionFor(3));
    for (let i = 0; i < 40; i++) {
      expect(trailX(i)).toBeGreaterThanOrEqual(0.18 - 1e-9);
      expect(trailX(i)).toBeLessThanOrEqual(0.82 + 1e-9);
    }
    expect(Math.abs(trailX(1) - trailX(0))).toBeGreaterThan(0.1);
  });
});

describe("explaining a mistake", () => {
  it("gives the reason written for the option the learner picked", () => {
    const withWhy = { ...exercise[1], why: ["Too vague to say what the branch is for.", "It names the feature in two words.", "A single letter says nothing."] };
    expect(reasonFor(withWhy, 0)).toBe("Too vague to say what the branch is for.");
    expect(reasonFor(withWhy, 2)).toBe("A single letter says nothing.");
    expect(reasonFor(exercise[1], 0)).toBeNull();
    expect(reasonFor({ ...withWhy, why: ["only one"] }, 0)).toBeNull();
  });

  it("falls back to the sentence of the teaching card that matches the question", () => {
    const long = [
      section("s1", "Branches", "Git keeps history. A feature branch keeps unfinished work away from the main branch so teammates are not blocked. Branches are cheap."),
      section("s2", "Review", "Open a pull request; reviewers comment, you push fixes, then the branch is merged."),
    ];
    expect(reminderFor(exercise[0], long)).toBe("A feature branch keeps unfinished work away from the main branch so teammates are not blocked.");
    // a short best sentence brings the next one along
    expect(reminderFor(exercise[2], long)).toBe("Open a pull request; reviewers comment, you push fixes, then the branch is merged.");
    expect(reminderFor(exercise[3], long)).toBeNull();
  });
});
