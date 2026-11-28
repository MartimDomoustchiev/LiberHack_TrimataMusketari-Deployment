import { z } from "zod";
import { normalizeSkill, type LessonContent } from "@/lib/contracts";

/**
 * Reading stored lesson content (path_lessons.lesson_content) safely. The lesson loader writes it; the player, the
 * exercise scorer and the tutor read it. Stored JSON is untrusted: anything that doesn't match exactly is rejected
 * (returns null) so the loader writes the lesson again instead of showing something broken.
 */

const Section = z.object({ id: z.string().min(1).max(20), heading: z.string().max(200), body: z.string().min(1).max(6000), speakable: z.string().max(6000) });
const Source = z.object({ openalexId: z.string().regex(/^[TW]\d{1,12}$/), title: z.string().min(1).max(300), year: z.number().int().nullable(), url: z.string().url().max(2000) });
const Concept = z.object({ tag: z.string().min(1).max(60), label: z.string().min(1).max(80), skill: z.string().min(1).max(80).transform(normalizeSkill) });
const Question = z
  .object({
    id: z.string().min(1).max(20),
    concept: z.string().min(1).max(60),
    kind: z.enum(["choice", "truefalse", "fill"]),
    prompt: z.string().min(1).max(500),
    options: z.array(z.string().min(1).max(200)).min(2).max(4),
    answer: z.number().int().min(0),
    explain: z.string().max(600),
    why: z.array(z.string().min(1).max(300)).optional(),
  })
  .refine((q) => q.answer < q.options.length, "answer must point at an option")
  .refine((q) => q.why === undefined || q.why.length === q.options.length, "one reason per option")
  .refine((q) => q.kind !== "truefalse" || q.options.length === 2, "true/false has two options")
  .refine((q) => q.kind !== "fill" || q.prompt.includes("___"), "a fill-in question has a blank");

export const LessonContentSchema = z.object({
  sections: z.array(Section).min(1).max(8),
  sources: z.array(Source).max(10),
  concepts: z.array(Concept).min(1).max(10),
  exercise: z.array(Question).min(1).max(12),
  recap: z.array(z.string().min(1).max(200)).min(1).max(5).optional(),
});

/** Stored content as LessonContent, or null when missing or malformed. Question and section ids must be unique. */
export function parseLessonContent(value: unknown): LessonContent | null {
  const parsed = LessonContentSchema.safeParse(value);
  if (!parsed.success) return null;
  const c = parsed.data;
  if (new Set(c.sections.map((s) => s.id)).size !== c.sections.length) return null;
  if (new Set(c.exercise.map((q) => q.id)).size !== c.exercise.length) return null;
  return c as LessonContent;
}
