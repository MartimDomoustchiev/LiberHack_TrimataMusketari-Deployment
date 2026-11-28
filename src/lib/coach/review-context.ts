import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { normalizeSkill, type AttemptResult, type Concept } from "@/lib/contracts";
import type { Lang } from "@/lib/i18n/dictionaries";
import { AttemptResultsSchema, ExerciseQuestionSchema } from "@/lib/learn/content";
import { exerciseForClient } from "@/lib/learn/questions";
import { clientQuestionKinds } from "@/lib/mobile-context";
import { selectReviewConcepts, type ReviewAnswer, type ReviewTarget } from "./review";

export const reviewAttemptResults = AttemptResultsSchema.refine((results) => results.every(({ concept }) => concept.length > 0));

const conceptSchema = z.object({
  tag: z.string().min(1),
  label: z.string().min(1),
  skill: z.string().transform(normalizeSkill).refine(Boolean),
});
const lessonSchema = z.object({
  sections: z.array(z.object({ heading: z.string(), body: z.string() })).catch([]),
  concepts: z.array(conceptSchema).catch([]),
  exercise: z.array(ExerciseQuestionSchema).catch([]),
}).catch({ sections: [], concepts: [], exercise: [] });

export type ReviewAttemptRow = { id: string; lesson_id: string; results: unknown; created_at: string };
type LessonRow = { id: string; sort_order: number; lang: Lang; concepts: unknown; lesson_content: unknown };
type Lesson = {
  id: string; order: number; lang: Lang; concepts: Concept[]; content: z.infer<typeof lessonSchema>;
};

function parseLesson(row: LessonRow): Lesson {
  const stored = z.array(conceptSchema).catch([]).parse(row.concepts);
  const storedContent = lessonSchema.parse(row.lesson_content);
  const content = { ...storedContent, exercise: exerciseForClient(storedContent.exercise, clientQuestionKinds()) };
  const concepts = new Map(content.concepts.map((concept) => [concept.tag, concept]));
  for (const concept of stored) concepts.set(concept.tag, concept);
  return { id: row.id, order: row.sort_order, lang: row.lang, concepts: [...concepts.values()], content };
}

function targetFor(tag: string, current: Lesson, others: Lesson[]): ReviewTarget | null {
  const sources = [current, ...others];
  const source = sources.find(({ content }) => content.exercise.some((question) => question.concept === tag))
    ?? sources.find(({ concepts, content }) =>
      content.sections.length && concepts.some((concept) => concept.tag === tag));
  const concept = sources.flatMap((lesson) => lesson.concepts).find((concept) => concept.tag === tag);
  if (!source || !concept) return null;
  const lessonText = source.content.sections.slice(0, 8)
    .map(({ heading, body }) => `${heading.slice(0, 120)}\n${body.slice(0, 600)}`)
    .join("\n\n")
    .slice(0, 4_000);
  return { concept, lessonText, exercise: source.content.exercise, exerciseLang: source.lang };
}

/** Read the caller's earlier step activity and resolve each selected tag to its lesson material. */
export async function loadReviewTargets(
  supabase: SupabaseClient, userId: string, attempt: ReviewAttemptRow, results: AttemptResult[],
) {
  const { data: lesson, error } = await supabase.from("path_lessons")
    .select("id, step_id, sort_order, lang, concepts, lesson_content")
    .eq("id", attempt.lesson_id)
    .eq("user_id", userId)
    .maybeSingle<LessonRow & { step_id: string }>();
  if (error) throw error;
  if (!lesson) return null;

  const { data: stepRows, error: stepError } = await supabase.from("path_lessons")
    .select("id, sort_order, lang, concepts, lesson_content")
    .eq("step_id", lesson.step_id)
    .eq("user_id", userId)
    .order("sort_order")
    .order("id")
    .returns<LessonRow[]>();
  if (stepError) throw stepError;
  const current = parseLesson(lesson);
  const step = (stepRows ?? []).map(parseLesson);
  const earlier = step.filter(({ order }) => order < current.order);
  const targets = (tags: string[], sources: Map<string, Lesson[]> = new Map()) =>
    tags.map((tag) => targetFor(tag, current, sources.get(tag) ?? []));

  if (earlier.length === 0) {
    return { targets: targets(selectReviewConcepts(results, [], [])), lang: current.lang };
  }

  const { data: previous, error: previousError } = await supabase.from("lesson_attempts")
    .select("id, lesson_id, created_at")
    .eq("user_id", userId)
    .in("lesson_id", step.map(({ id }) => id))
    .order("created_at")
    .order("id")
    .returns<Omit<ReviewAttemptRow, "results">[]>();
  if (previousError) throw previousError;
  const earlierIds = new Set(earlier.map(({ id }) => id));
  const earlierAttempts = (previous ?? []).filter(({ lesson_id, created_at }) =>
    earlierIds.has(lesson_id) && Date.parse(created_at) < Date.parse(attempt.created_at));
  if (earlierAttempts.length === 0) {
    return { targets: targets(selectReviewConcepts(results, [], [])), lang: current.lang };
  }

  const [mentors, reviews] = await Promise.all([
    supabase.from("mentor_reviews")
      .select("attempt_id, weak_concepts")
      .eq("user_id", userId)
      .in("attempt_id", earlierAttempts.map(({ id }) => id))
      .returns<{ attempt_id: string; weak_concepts: string[] }[]>(),
    supabase.from("review_tests")
      .select("results")
      .eq("user_id", userId)
      .in("attempt_id", (previous ?? []).filter(({ id }) => id !== attempt.id).map(({ id }) => id))
      .returns<{ results: { answers: ReviewAnswer[] } | null }[]>(),
  ]);
  if (mentors.error) throw mentors.error;
  if (reviews.error) throw reviews.error;

  const byAttempt = new Map((mentors.data ?? []).map((row) => [row.attempt_id, row.weak_concepts]));
  const byLesson = new Map(earlier.map((row) => [row.id, row]));
  const sources = new Map<string, Lesson[]>();
  const weak = earlierAttempts.flatMap((row) => (byAttempt.get(row.id) ?? []).map((tag) => {
    const origin = byLesson.get(row.lesson_id)!;
    const localized = earlier.find(({ order, lang }) => order === origin.order && lang === current.lang);
    const candidates = localized && localized.id !== origin.id ? [localized, origin] : [origin];
    sources.set(tag, [...candidates, ...(sources.get(tag) ?? [])]);
    return { tag, at: row.created_at };
  }));
  const answers = (reviews.data ?? []).flatMap((row) => row.results?.answers ?? []);
  return { targets: targets(selectReviewConcepts(results, weak, answers), sources), lang: current.lang };
}
