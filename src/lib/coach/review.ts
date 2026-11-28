import { z } from "zod";
import { pickReviewConcepts } from "@/lib/coach/mentor";
import type { AttemptResult, Concept, ExerciseQuestion, SkillEvidence } from "@/lib/contracts";
import { EVIDENCE_LEVEL } from "@/lib/contracts";
import { coachCopy } from "@/lib/i18n/coach";
import type { Lang } from "@/lib/i18n/dictionaries";
import { quizBg, quizEn } from "@/lib/i18n/quiz";
import type { StoredExerciseQuestion } from "@/lib/learn/content";
import { isClosedQuestion } from "@/lib/learn/questions";
import { scoreAnswers } from "@/lib/quiz";

const MIN_QUESTIONS = 3;
const MAX_QUESTIONS = 6;
export const reviewDraftQuestion = z.object({
  kind: z.string(),
  prompt: z.string(),
  options: z.array(z.string()),
  answer: z.number(),
  recap: z.string(),
  explain: z.string(),
});

export const reviewDraftPair = z.object({
  concept: z.string(),
  first: reviewDraftQuestion,
  followUp: reviewDraftQuestion,
});

type DraftQuestion = z.infer<typeof reviewDraftQuestion>;
type ReviewQuestion = ExerciseQuestion & { recap: string };
type QuestionPair = { first: ReviewQuestion; followUp: ReviewQuestion };
type ReviewItem = QuestionPair & { concept: Concept; graded: boolean };
export type ReviewPlan = ReviewItem[];
export type ReviewAnswer = AttemptResult & { answeredAt: string };
export type ReviewTarget = {
  concept: Concept;
  lessonText: string;
  exercise: readonly StoredExerciseQuestion[];
  exerciseLang?: Lang;
};

export type PublicReviewQuestion = Pick<
  ReviewQuestion, "id" | "concept" | "kind" | "prompt" | "options" | "recap"
>;
export type ReviewSummary = {
  passed: boolean;
  mastered: Pick<Concept, "tag" | "label">[];
  stillWeak: Pick<Concept, "tag" | "label">[];
};
export type ReviewState =
  | { status: "clean" }
  | {
    status: "question";
    reviewTestId: string;
    question: PublicReviewQuestion;
    position: number;
    total: number;
    isFollowUp: boolean;
    practice: boolean;
  }
  | { status: "complete"; summary: ReviewSummary };

export type ReviewFeedback = { correct: boolean; chosen: number; explanation: string };
export type ReviewFailureReason =
  | "unavailable" | "notFound" | "notReady" | "preparing" | "invalidAnswer" | "retry";
export type ReviewFailure = { ok: false; reason: ReviewFailureReason; error: string };
export type StartReviewResult = { ok: true; state: ReviewState } | ReviewFailure;
export type AnswerReviewResult = { ok: true; state: ReviewState; feedback: ReviewFeedback } | ReviewFailure;

type WeakConcept = { tag: string; at: string };
const sentenceSegmenter = new Intl.Segmenter(["bg", "en"], { granularity: "sentence" });

function sentences(text: string): string[] {
  return Array.from(sentenceSegmenter.segment(text.trim()), ({ segment }) => segment.trim());
}

function normalized(text: string) {
  return text.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

/** Return current misses first, then earlier weaknesses that a subsequent review has not cleared. */
export function selectReviewConcepts(
  attempt: readonly AttemptResult[],
  earlierWeak: readonly WeakConcept[],
  reviewAnswers: readonly ReviewAnswer[],
): string[] {
  const lastCorrect = new Map<string, number>();
  for (const answer of reviewAnswers) {
    if (!answer.correct) continue;
    const timestamp = Date.parse(answer.answeredAt);
    if (timestamp > (lastCorrect.get(answer.concept) ?? -Infinity)) {
      lastCorrect.set(answer.concept, timestamp);
    }
  }
  const unresolved = earlierWeak
    .filter(({ tag, at }) => (lastCorrect.get(tag) ?? -Infinity) < Date.parse(at))
    .map(({ tag }) => tag);
  return pickReviewConcepts(attempt, unresolved).slice(0, MAX_QUESTIONS);
}

function validOptions(question: DraftQuestion, lang?: Lang) {
  const { kind, options, answer } = question;
  if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) return false;
  const keys = options.map(normalized);
  if (keys.includes("") || new Set(keys).size !== keys.length) return false;
  if (kind === "truefalse") {
    if (!lang) return keys.length === 2;
    const truth = (lang === "bg" ? quizBg : quizEn).trueFalse;
    return keys.length === 2 && truth.every((option) => keys.includes(normalized(option)));
  }
  if (kind !== "choice" && kind !== "fill") return false;
  return options.length >= 3 && options.length <= 4 && (kind !== "fill" || question.prompt.includes("___"));
}

function cleanDraft(question: DraftQuestion, concept: string, lang: Lang): ReviewQuestion | null {
  const { kind, answer } = question;
  if (kind !== "choice" && kind !== "truefalse" && kind !== "fill") return null;
  const prompt = question.prompt.trim();
  const options = question.options.map((text) => text.trim());
  const recap = question.recap.trim();
  const explain = question.explain.trim();
  if (!prompt || prompt.length > 240 || options.some((text) => text.length > 120)) return null;
  if (!explain || explain.length > 420 || recap.length > 420) return null;
  const count = sentences(recap).length;
  if (count < 2 || count > 3 || !validOptions({ kind, prompt, options, answer, recap, explain }, lang)) {
    return null;
  }
  return { id: "", concept, kind, prompt, options, answer, recap, explain };
}

/** Keep valid AI question pairs for chosen concepts, with one distinct pair per concept. */
export function sanitizeReviewDraft(
  raw: unknown, tags: readonly string[], lang: Lang,
): Map<string, QuestionPair> {
  const pairs = new Map<string, QuestionPair>();
  if (!Array.isArray(raw)) return pairs;
  const allowed = new Set(tags);
  for (const item of raw) {
    const parsed = reviewDraftPair.safeParse(item);
    if (!parsed.success) continue;
    const tag = parsed.data.concept.trim();
    if (!allowed.has(tag) || pairs.has(tag)) continue;
    const first = cleanDraft(parsed.data.first, tag, lang);
    const followUp = cleanDraft(parsed.data.followUp, tag, lang);
    if (!first || !followUp) continue;
    if (normalized(first.prompt) === normalized(followUp.prompt)) continue;
    if (normalized(first.recap) === normalized(followUp.recap)) continue;
    pairs.set(tag, { first, followUp });
  }
  return pairs;
}

function rotateOptions(question: ReviewQuestion): ReviewQuestion {
  const { options, answer } = question;
  return {
    ...question,
    options: [...options.slice(1), options[0]],
    answer: (answer + options.length - 1) % options.length,
  };
}

function exerciseQuestion(question: ExerciseQuestion, lang: Lang): ReviewQuestion | null {
  const options = question.options.map((option) => option.trim());
  if (!question.prompt.trim() || !question.explain.trim()) return null;
  if (!validOptions({ ...question, options, recap: "" })) return null;
  const recap = sentences(question.explain).slice(0, 3);
  if (recap.length === 1) {
    if (!/[.!?…]["”»)]?$/.test(recap[0])) recap[0] += ".";
    recap.push(coachCopy[lang].review.recallRule);
  }
  return { ...question, options, recap: recap.join(" ") };
}

function exercisePair(target: ReviewTarget, lang: Lang, offset = 0): QuestionPair | null {
  const exerciseLang = target.exerciseLang ?? lang;
  const questions = target.exercise
    .filter(isClosedQuestion)
    .filter(({ concept }) => concept === target.concept.tag)
    .map((question) => exerciseQuestion(question, exerciseLang))
    .filter((question): question is ReviewQuestion => question !== null);
  if (questions.length === 0) return null;
  const first = questions[offset % questions.length];
  const other = questions.find((question) => normalized(question.prompt) !== normalized(first.prompt));
  let followUp = other ?? rotateOptions(first);
  if (normalized(followUp.recap) === normalized(first.recap)) {
    const rule = sentences(followUp.explain).slice(0, 2).join(" ");
    followUp = { ...followUp, recap: `${coachCopy[exerciseLang].review.rethink} ${rule}` };
  }
  return { first, followUp };
}

/**
 * Build three to six primary questions with one graded pair per concept.
 * Extra primary questions fill short tests with practice on the same concepts.
 */
export function buildReviewPlan(
  targets: readonly ReviewTarget[],
  lang: Lang,
  generated: ReadonlyMap<string, QuestionPair> = new Map(),
): ReviewPlan | null {
  const chosen = [...new Map(targets.map((target) => [target.concept.tag, target])).values()]
    .slice(0, MAX_QUESTIONS).flatMap((target) => {
      const ai = generated.get(target.concept.tag);
      const primary = ai ?? exercisePair(target, lang);
      return primary ? [{ target, ai, primary }] : [];
    });
  if (chosen.length === 0) return null;
  const plan: ReviewPlan = [];
  for (let index = 0; index < Math.max(MIN_QUESTIONS, chosen.length); index++) {
    const { target, ai, primary } = chosen[index % chosen.length];
    const graded = index < chosen.length;
    const pair = graded ? primary : exercisePair(target, lang, Math.floor(index / chosen.length)) ?? (ai && {
      first: rotateOptions(ai.first),
      followUp: rotateOptions(ai.followUp),
    });
    if (!pair) return null;
    plan.push({
      concept: target.concept,
      graded,
      first: { ...pair.first, id: `${index + 1}-first` },
      followUp: { ...pair.followUp, id: `${index + 1}-follow-up` },
    });
  }
  return plan;
}

function scoreConcepts(plan: ReviewPlan, answers: readonly ReviewAnswer[]): ReviewSummary {
  const correct = new Set(answers.filter((answer) => answer.correct).map((answer) => answer.questionId));
  const mastered: ReviewSummary["mastered"] = [];
  const stillWeak: ReviewSummary["stillWeak"] = [];
  for (const { concept: { tag, label }, graded, first, followUp } of plan) {
    if (!graded) continue;
    const list = correct.has(first.id) || correct.has(followUp.id) ? mastered : stillWeak;
    list.push({ tag, label });
  }
  return { passed: stillWeak.length === 0, mastered, stillWeak };
}

function activeQuestion(plan: ReviewPlan, answers: readonly ReviewAnswer[]) {
  const byId = new Map(answers.map((answer) => [answer.questionId, answer]));
  for (const [index, { first, followUp }] of plan.entries()) {
    const result = byId.get(first.id);
    if (!result) return { question: first, position: index + 1, isFollowUp: false };
    if (!result.correct && !byId.has(followUp.id)) {
      return { question: followUp, position: index + 1, isFollowUp: true };
    }
  }
  return null;
}

/** Project the current question into an explicit browser-safe shape or return the completed summary. */
export function presentReview(
  plan: ReviewPlan, answers: readonly ReviewAnswer[], reviewTestId: string,
): ReviewState {
  const active = activeQuestion(plan, answers);
  if (!active) return { status: "complete", summary: scoreConcepts(plan, answers) };
  const { id, concept, kind, prompt, options, recap } = active.question;
  return {
    status: "question",
    reviewTestId,
    question: { id, concept, kind, prompt, options, recap },
    position: active.position,
    total: plan.length,
    isFollowUp: active.isFollowUp,
    practice: !plan[active.position - 1].graded,
  };
}

/** Grade only the active question. A replay returns the original outcome without changing progress. */
export function gradeReviewAnswer(
  plan: ReviewPlan, answers: readonly ReviewAnswer[], questionId: string, chosen: number, answeredAt: string,
): { answer: ReviewAnswer; feedback: ReviewFeedback; isNew: boolean } | null {
  const item = plan.find(({ first, followUp }) => first.id === questionId || followUp.id === questionId);
  if (!item) return null;
  const isFirst = item.first.id === questionId;
  const question = isFirst ? item.first : item.followUp;
  const saved = answers.find((answer) => answer.questionId === questionId);
  if (!saved) {
    if (activeQuestion(plan, answers)?.question.id !== questionId) return null;
    if (!Number.isInteger(chosen) || chosen < 0 || chosen >= question.options.length) return null;
  }
  const answer = saved ?? {
    questionId,
    chosen,
    correct: scoreAnswers([question], [chosen]) === 1,
    concept: question.concept,
    answeredAt,
  };
  const explanation = isFirst && !answer.correct ? item.followUp.recap : question.explain;
  return { answer, feedback: { correct: answer.correct, chosen: answer.chosen, explanation }, isNew: !saved };
}

/** Map each mastered concept to one stable, concept-specific evidence record. */
export function reviewEvidence(
  plan: ReviewPlan, summary: ReviewSummary, reviewTestId: string,
): SkillEvidence[] {
  const mastered = new Set(summary.mastered.map(({ tag }) => tag));
  return plan.filter(({ concept, graded }) => graded && mastered.has(concept.tag))
    .map(({ concept }) => ({
      level: EVIDENCE_LEVEL.review,
      source: "review",
      skill: concept.skill,
      refId: `${reviewTestId}:${concept.tag}`,
    }));
}
