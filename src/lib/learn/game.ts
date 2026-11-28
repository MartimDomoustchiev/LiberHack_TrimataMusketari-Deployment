/**
 * The learning game: pure rules shared by the level (src/components/learn/game/level.tsx) and the world map
 * (src/app/path/page.tsx). No React, no database, so everything here is unit-tested (tests/learn-game.test.ts).
 */
import type { ExerciseQuestion, LessonSection } from "@/lib/contracts";
import type { LevelQuestion } from "./answer-state";
import { isClosedQuestion } from "./questions";

// ------------------------------------------------------------------ the level: teach, then play what was taught

export type LevelStep = { kind: "learn"; section: number } | { kind: "question"; question: number };

const STOP = new Set(
  ("the and that this with from your have will what when which into than then they them their there about these those " +
    "does because also only more most some such each other just like over under very much many true false " +
    "ако или това тази тези като също които който която което може трябва само всеки всяка всичко когато защото " +
    "където между след преди през отколкото много малко най вярно невярно").split(" "),
);

/** Word stems of a text (first five letters of each longer word), for a rough "what is this about" match. */
export function stems(text: string): Set<string> {
  return new Set(
    text.toLowerCase().normalize("NFKC").split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length > 3 && !STOP.has(w))
      .map((w) => w.slice(0, 5)),
  );
}

/**
 * The section that teaches a question: the one sharing the most word stems with the question, its correct answer
 * and its explanation. A tie goes to the LATER section (so the question never comes before what it needs).
 * -1 when nothing matches: such a question is asked in the final round, after every section.
 */
export function teachingSection(question: ExerciseQuestion, sections: readonly LessonSection[]): number {
  const words = stems(`${question.prompt} ${question.options[question.answer] ?? ""} ${question.explain}`);
  let best = -1;
  let bestScore = 0;
  sections.forEach((section, i) => {
    const own = stems(`${section.heading} ${section.body}`);
    let score = 0;
    for (const w of words) if (own.has(w)) score++;
    if (score > 0 && score >= bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
}

/**
 * A short reminder for a missed question in a lesson without per-option reasons: the sentence of the teaching section
 * that shares the most word stems with the question (plus the next sentence when it is very short). Null when no
 * sentence matches.
 */
export function reminderFor(question: ExerciseQuestion, sections: readonly LessonSection[]): string | null {
  const s = teachingSection(question, sections);
  if (s < 0) return null;
  const words = stems(`${question.prompt} ${question.options[question.answer] ?? ""} ${question.explain}`);
  const sentences = sections[s].body.split(/(?<=[.!?…])\s+|\n+/).map((x) => x.trim()).filter(Boolean);
  let best = -1;
  let bestScore = 0;
  sentences.forEach((sentence, i) => {
    let score = 0;
    for (const w of stems(sentence)) if (words.has(w)) score++;
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  });
  if (best < 0) return null;
  const text = sentences[best].length < 70 && sentences[best + 1] ? `${sentences[best]} ${sentences[best + 1]}` : sentences[best];
  return text.length > 280 ? `${text.slice(0, 279).trimEnd()}…` : text;
}

/** Why the picked option is wrong (lessons generated with per-option reasons), or null. */
export function reasonFor(question: ExerciseQuestion, chosen: number): string | null {
  return question.why?.length === question.options.length ? question.why[chosen] ?? null : null;
}

/**
 * The order of a level: each section as a card, followed by the questions it teaches (in their original order);
 * questions that match no section come last. Every section and every question appears exactly once.
 */
export function buildLevelPlan(sections: readonly LessonSection[], exercise: readonly ExerciseQuestion[]): LevelStep[] {
  const after = sections.map(() => [] as number[]);
  const last: number[] = [];
  exercise.forEach((q, i) => {
    const s = teachingSection(q, sections);
    (s >= 0 ? after[s] : last).push(i);
  });
  const plan: LevelStep[] = [];
  sections.forEach((_, s) => {
    plan.push({ kind: "learn", section: s });
    for (const q of after[s]) plan.push({ kind: "question", question: q });
  });
  for (const q of last) plan.push({ kind: "question", question: q });
  return plan;
}

export function interactiveLevelPlan(sections: readonly LessonSection[], exercise: readonly LevelQuestion[]): LevelStep[] {
  return buildLevelPlan(sections, exercise.map((question) => {
    if (isClosedQuestion(question)) return question;
    // Feed the existing matcher only the words the learner sees before checking.
    let items: readonly string[] = [];
    switch (question.kind) {
      case "multi": items = question.options; break;
      case "order": items = question.items; break;
      case "match": items = [...question.left, ...question.right]; break;
      case "task": items = question.rubric; break;
    }
    return {
      id: question.id, concept: question.concept, kind: "choice",
      prompt: [question.prompt, ...items].join(" "), options: [], answer: -1, explain: "",
    };
  }));
}

/** A fill-in question is shown as a sentence with a gap only when its prompt has exactly one gap. */
export function fillParts(question: Pick<ExerciseQuestion, "kind" | "prompt">): [string, string] | null {
  if (question.kind !== "fill") return null;
  const parts = question.prompt.split("___");
  return parts.length === 2 ? [parts[0], parts[1]] : null;
}

// ------------------------------------------------------------------ scoring shown to the learner

/** Stars for a finished level, from the SERVER's score: 3 = no mistakes, 2 = at least two thirds right, 1 = finished. */
export function starsFor(correct: number, total: number): 0 | 1 | 2 | 3 {
  if (!(total > 0) || correct < 0) return 0;
  if (correct >= total) return 3;
  if (correct * 3 >= total * 2) return 2;
  return 1;
}

/** Best stars per lesson from its attempts (a replay never lowers what was earned). */
export function bestStars(attempts: readonly { lesson_id: string; correct: number; total: number }[]): Map<string, 0 | 1 | 2 | 3> {
  const best = new Map<string, 0 | 1 | 2 | 3>();
  for (const a of attempts) {
    const s = starsFor(a.correct, a.total);
    if (s > (best.get(a.lesson_id) ?? 0)) best.set(a.lesson_id, s);
  }
  return best;
}

// ------------------------------------------------------------------ the player's stats (streak, XP)

const sofia = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Sofia", year: "numeric", month: "2-digit", day: "2-digit" });

/** The calendar day in Sofia (YYYY-MM-DD) of a moment. */
export function sofiaDay(date: Date | string): string {
  return sofia.format(new Date(date));
}

function shiftDay(day: string, by: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
}

export type PlayerStats = { xp: number; todayXp: number; streak: number; playedToday: boolean };

/**
 * From the learner's finished levels: total XP, today's XP, and the streak (days in a row with at least one finished
 * level, counting today, or ending yesterday when nothing was played yet today).
 */
export function playerStats(attempts: readonly { xp: number | null; created_at: string }[], now = new Date()): PlayerStats {
  const today = sofiaDay(now);
  const days = new Set<string>();
  let xp = 0;
  let todayXp = 0;
  for (const a of attempts) {
    const day = sofiaDay(a.created_at);
    days.add(day);
    xp += Math.max(0, a.xp ?? 0);
    if (day === today) todayXp += Math.max(0, a.xp ?? 0);
  }
  const playedToday = days.has(today);
  let cursor = playedToday ? today : shiftDay(today, -1);
  let streak = 0;
  while (days.has(cursor)) {
    streak++;
    cursor = shiftDay(cursor, -1);
  }
  return { xp, todayXp, streak, playedToday };
}

// ------------------------------------------------------------------ the world: themed by the dream job

export type Theme = "tech" | "design" | "architecture" | "health" | "culinary" | "business" | "science" | "education" | "law" | "media" | "general";

/** Same detection as the phone app (mobile/src/lib/career.ts), so the fox wears the same outfit on both. */
const THEMES: [Theme, RegExp][] = [
  ["architecture", /архитект|architect|строител|civil engineer/i],
  ["tech", /програм|разработ|софтуер|инженер|данни|анализатор|изкуствен интелект|кибер|тестер|developer|program|software|engineer|data|analyst|\bai\b|machine learning|cyber|\bqa\b/i],
  ["health", /медицин|лекар|сестра|doctor|nurs|medical|health/i],
  ["culinary", /готвач|кулинар|chef|cook/i],
  ["education", /учител|преподав|teacher|education/i],
  ["law", /адвокат|юрист|право|lawyer|legal/i],
  ["media", /журналист|меди|journalis|media/i],
  ["business", /менидж|бизнес|маркетинг|management|manager|business|marketing/i],
  ["science", /биолог|наук|химик|физик|scient|biolog|chemist/i],
  ["design", /дизайн|designer|design/i],
];

export function careerTheme(dream: string): Theme {
  return THEMES.find(([, pattern]) => pattern.test(dream))?.[0] ?? "general";
}

/**
 * One region of the world per chapter: the regions take turns through four moods. The colours live in CSS
 * (.g-region-0 .. .g-region-3 in globals.css, with dark-theme versions); this says which class and which scenery.
 */
export type Scenery = "city" | "forest" | "mountains" | "coast";
export type Region = { index: 0 | 1 | 2 | 3; scenery: Scenery };

const REGIONS: Region[] = [
  { index: 0, scenery: "city" },
  { index: 1, scenery: "forest" },
  { index: 2, scenery: "mountains" },
  { index: 3, scenery: "coast" },
];

export function regionFor(chapterIndex: number): Region {
  return REGIONS[((chapterIndex % REGIONS.length) + REGIONS.length) % REGIONS.length];
}

/**
 * Horizontal place of a stop on the winding trail, as a fraction of the trail's width (0.18 .. 0.82). The trail
 * swings in a long, smooth curve so neighbours never sit straight above each other.
 */
export function trailX(index: number): number {
  return 0.5 + 0.32 * Math.sin((index * Math.PI) / 3.2);
}
