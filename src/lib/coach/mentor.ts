import type { AttemptResult, Concept, LessonSection, MentorInput, MentorReview } from "@/lib/contracts";
import { coachCopy } from "@/lib/i18n/coach";
import type { Lang } from "@/lib/i18n/dictionaries";

const MAX_TUTOR_QUESTIONS = 10;
const MAX_TUTOR_QUESTION_LENGTH = 300;

export const mentorReviewLimits = { summary: 400, strength: 140, nextAction: 200, items: 3 };

export type MentorContext = MentorInput & { lessonText?: string };
export type MentorReviewResult =
  | { ok: true; review: MentorReview; source: "ai" | "fallback" }
  | { ok: false; error: string };

type MentorInputParts = {
  lesson: { concepts: Concept[]; sections?: Pick<LessonSection, "heading" | "body">[] };
  progress?: { timeSpentS: number; replays: number } | null;
  tutorMessages: readonly { role: "user" | "assistant"; content: string }[];
  attempt?: { results: AttemptResult[] } | null;
};

function boundedText(value: unknown, limit: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, limit).trimEnd() : "";
}

/** Assemble mentor evidence from the lesson and tutor messages ordered oldest to newest. */
export function buildMentorInput({
  lesson, progress, tutorMessages, attempt,
}: MentorInputParts): MentorContext {
  const tutorQuestions = tutorMessages
    .filter((message) => message.role === "user" && message.content.trim())
    .slice(-MAX_TUTOR_QUESTIONS)
    .map((message) => boundedText(message.content, MAX_TUTOR_QUESTION_LENGTH));
  const lessonText = lesson.sections
    ?.slice(0, 8)
    .map(({ heading, body }) => `${boundedText(heading, 100)}\n${boundedText(body, 500)}`.trim())
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 4_000);

  return {
    concepts: lesson.concepts,
    timeSpentS: progress?.timeSpentS ?? 0,
    replays: progress?.replays ?? 0,
    tutorQuestions,
    ...(attempt && { results: attempt.results }),
    ...(lessonText && { lessonText }),
  };
}

/** Validate and trim review text, retaining only concept tags that belong to the lesson. */
export function sanitizeMentorReview(raw: unknown, lessonConcepts: readonly Concept[]): MentorReview | null {
  if (!raw || typeof raw !== "object") return null;

  const { summary, strengths, weakConcepts, nextAction } = raw as Record<string, unknown>;
  const cleanSummary = boundedText(summary, mentorReviewLimits.summary);
  const cleanNextAction = boundedText(nextAction, mentorReviewLimits.nextAction);
  if (!cleanSummary || !cleanNextAction) return null;

  const cleanStrengths = Array.isArray(strengths)
    ? strengths.map((item) => boundedText(item, mentorReviewLimits.strength)).filter(Boolean)
    : [];
  const seen = new Set<string>();
  const uniqueStrengths = cleanStrengths.filter((strength) => {
    const key = strength.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const tags = new Set(lessonConcepts.map(({ tag }) => tag));
  const cleanWeak = Array.isArray(weakConcepts)
    ? weakConcepts.filter((tag): tag is string => typeof tag === "string").map((tag) => tag.trim())
    : [];

  return {
    summary: cleanSummary,
    strengths: uniqueStrengths.slice(0, mentorReviewLimits.items),
    weakConcepts: [...new Set(cleanWeak.filter((tag) => tags.has(tag)))].slice(0, mentorReviewLimits.items),
    nextAction: cleanNextAction,
  };
}

/** Select missed concepts followed by unresolved concepts supplied from this same step. */
export function pickReviewConcepts(
  attemptResults: readonly AttemptResult[],
  earlierWeak: readonly string[],
): string[] {
  const missed = attemptResults.filter((result) => !result.correct).map((result) => result.concept);
  return [...new Set([...missed, ...earlierWeak].filter(Boolean))];
}

/** Build localized feedback from recorded activity without calling a model. */
export function fallbackMentorReview(input: MentorInput, lang: Lang): MentorReview {
  const copy = coachCopy[lang];
  const results = input.results ?? [];
  if (results.length === 0) {
    const minutes = Math.floor(input.timeSpentS / 60);
    const seconds = input.timeSpentS % 60;
    return {
      summary: [
        copy.studyTime(minutes, seconds),
        copy.tutorQuestions(input.tutorQuestions.length),
        copy.replays(input.replays),
      ].join(" "),
      strengths: [],
      weakConcepts: [],
      nextAction: copy.recallConcept,
    };
  }

  const labels = new Map(input.concepts.map(({ tag, label }) => [tag, boundedText(label, 70)]));
  const missed = pickReviewConcepts(results, []);
  const weakConcepts = missed.filter((tag) => labels.has(tag)).slice(0, mentorReviewLimits.items);
  const correctResults = results.filter((result) => result.correct);
  const strengths = [...new Set(correctResults.map((result) => result.concept))]
    .filter((tag) => !missed.includes(tag))
    .map((tag) => labels.get(tag))
    .filter((label): label is string => Boolean(label))
    .slice(0, mentorReviewLimits.items)
    .map(copy.conceptStrength);
  const weakLabels = weakConcepts.map((tag) => labels.get(tag)).filter(Boolean);
  const score = copy.score(correctResults.length, results.length);
  const firstWeak = weakLabels[0];
  const nextAction = firstWeak
    ? copy.revisit(firstWeak)
    : missed.length > 0 ? copy.revisitMistake : copy.recallConcept;

  return {
    summary: firstWeak ? `${score} ${copy.review(weakLabels.join(", "))}` : score,
    strengths,
    weakConcepts,
    nextAction,
  };
}

/** Reuse a stored exercise review, recognizing the deterministic fallback in either language. */
export function reuseAttemptReview(
  saved: MentorReview | null,
  input: MentorInput,
): Extract<MentorReviewResult, { ok: true }> | null {
  if (!saved) return null;

  const matchesFallback = (["bg", "en"] as const).some((lang) => {
    const fallback = fallbackMentorReview(input, lang);
    return saved.summary === fallback.summary
      && saved.nextAction === fallback.nextAction
      && JSON.stringify(saved.strengths) === JSON.stringify(fallback.strengths)
      && JSON.stringify(saved.weakConcepts) === JSON.stringify(fallback.weakConcepts);
  });
  return { ok: true, review: saved, source: matchesFallback ? "fallback" : "ai" };
}
