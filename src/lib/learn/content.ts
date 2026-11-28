import { z } from "zod";
import { normalizeSkill } from "@/lib/contracts";
import { distinctIndexes, normalizeTyped, QUESTION_LIMITS, validExerciseText } from "./questions";

/**
 * Reading stored lesson content (path_lessons.lesson_content) safely. The lesson loader writes it; the player, the
 * exercise scorer and the tutor read it. Stored JSON is untrusted: anything that doesn't match exactly is rejected
 * (returns null) so the loader writes the lesson again instead of showing something broken.
 */

const Section = z.object({ id: z.string().min(1).max(20), heading: z.string().max(200), body: z.string().min(1).max(6000), speakable: z.string().max(6000) });
const Source = z.object({ openalexId: z.string().regex(/^[TW]\d{1,12}$/), title: z.string().min(1).max(300), year: z.number().int().nullable(), url: z.string().url().max(2000) });
const Concept = z.object({ tag: z.string().min(1).max(60), label: z.string().min(1).max(80), skill: z.string().min(1).max(80).transform(normalizeSkill) });
const limits = QUESTION_LIMITS;
const Base = z.object({
  id: z.string().min(1).max(20),
  concept: z.string().min(1).max(60),
  prompt: z.string().min(1).max(limits.prompt),
  explain: z.string().max(limits.explain),
});

const Closed = Base.extend({
  kind: z.enum(["choice", "truefalse", "fill"]),
  options: z.array(z.string().min(1).max(200)).min(2).max(4),
  answer: z.number().int().min(0),
  // one short reason per option (lessons generated from 2026-11-28 on)
  why: z.array(z.string().min(1).max(300)).optional(),
})
  .refine((q) => q.answer < q.options.length, "answer must point at an option")
  .refine((q) => q.why === undefined || q.why.length === q.options.length, "one reason per option")
  .refine((q) => q.kind !== "truefalse" || q.options.length === 2, "true/false has two options")
  .refine((q) => q.kind !== "fill" || q.prompt.includes("___"), "a fill-in question has a blank");

const Indexes = z.array(z.number().int().min(0));
const Item = z.string().min(1).max(limits.item);
const uniqueText = (values: string[]) => {
  const keys = values.map((value) => value.normalize("NFKC").trim().toLowerCase());
  return !keys.includes("") && new Set(keys).size === keys.length;
};
const items = ({ min, max }: { min: number; max: number }) =>
  z.array(Item).min(min).max(max).refine(uniqueText);

const Multi = Base.extend({
  kind: z.literal("multi"), options: items(limits.multiOptions), correct: Indexes.min(1).max(limits.multiOptions.max),
}).refine((q) => distinctIndexes(q.correct, q.options.length));
const Order = Base.extend({
  kind: z.literal("order"), items: items(limits.orderItems), order: Indexes.max(limits.orderItems.max),
}).refine((q) => q.order.length === q.items.length && distinctIndexes(q.order, q.items.length));
const Match = Base.extend({
  kind: z.literal("match"), left: items(limits.matchPairs), right: items(limits.matchPairs),
  pairs: Indexes.max(limits.matchPairs.max),
}).refine((q) => q.left.length === q.right.length && q.pairs.length === q.left.length && distinctIndexes(q.pairs, q.right.length));
const Typed = Base.extend({
  kind: z.literal("typed"),
  accepted: z.array(z.string().min(1).max(limits.typedAnswer).refine((value) => validExerciseText(value, limits.typedAnswer)))
    .min(1).max(limits.typedAccepted)
    .refine((values) => values.every(normalizeTyped)),
  hint: Item.optional(),
});
const Task = Base.extend({
  kind: z.literal("task"),
  rubric: z.array(z.string().min(1).max(limits.rubricItem)).min(limits.rubric.min).max(limits.rubric.max).refine(uniqueText),
  starter: z.string().min(1).max(limits.taskStarter).optional(),
});
const TaskDraft = Task.extend({
  modelAnswer: z.string().min(1).max(limits.modelAnswer).refine((answer) => Boolean(answer.trim()) && validExerciseText(answer, limits.modelAnswer)),
});
const TaskStored = Task.extend({
  sealedModelAnswer: z.string().max(6200).regex(/^v1\.[\w-]{16}\.[\w-]{22}\.[\w-]+$/),
});

export const ExerciseQuestionSchema = z.union([Closed, Multi, Order, Match, Typed, TaskDraft, TaskStored]);

export const AttemptResultsSchema = z.array(z.object({
  questionId: z.string(),
  chosen: z.number().int(),
  correct: z.boolean(),
  concept: z.string(),
  response: z.union([z.string().max(limits.taskAnswer), Indexes.max(limits.orderItems.max)]).optional(),
  score: z.number().min(0).max(1).optional(),
}));

export const LessonContentSchema = z.object({
  sections: z.array(Section).min(1).max(8),
  sources: z.array(Source).max(10),
  concepts: z.array(Concept).min(1).max(10),
  exercise: z.array(ExerciseQuestionSchema).min(1).max(12)
    .refine((questions) => questions.filter(({ kind }) => kind === "task").length <= limits.tasksPerLesson),
  recap: z.array(z.string().min(1).max(200)).min(1).max(5).optional(),
});

export type StoredLessonContent = z.infer<typeof LessonContentSchema>;
export type StoredExerciseQuestion = StoredLessonContent["exercise"][number];

/** Stored content, or null when missing or malformed. Question and section ids must be unique. */
export function parseLessonContent(value: unknown): StoredLessonContent | null {
  const parsed = LessonContentSchema.safeParse(value);
  if (!parsed.success) return null;
  const c = parsed.data;
  if (new Set(c.sections.map((s) => s.id)).size !== c.sections.length) return null;
  if (new Set(c.exercise.map((q) => q.id)).size !== c.exercise.length) return null;
  return c;
}
