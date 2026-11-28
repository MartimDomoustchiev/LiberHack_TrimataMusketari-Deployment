import "server-only";
import { generateText, Output } from "ai";
import { withModelFallback } from "@/lib/ai/model";
import type { JobLevel, Requirement } from "@/lib/compat/contracts-shim";
import {
  RequirementsSchema,
  buildRequirementsPrompt,
  cleanText,
  keywordRequirements,
  MAX_DESCRIPTION_CHARS,
  MAX_TITLE_CHARS,
  requirementsFromTechStack,
  sanitizeRequirements,
} from "@/lib/compat/requirements-core";

/**
 * The skills a job asks for, as normalized requirements (weight 3 = must have, minLevel 1-100, at most 12).
 *
 * 1. `techStack` (dev.bg gives one) is used directly: normalized, weight 2, minLevel about 50. No AI.
 * 2. Otherwise Gemini reads title + description (capped, passed as data, with the system prompt saying so)
 *    and every skill it returns is normalized, deduplicated and clamped.
 * 3. If the AI is unavailable (or `guard` says no), a keyword scan of the text is used, and only when it
 *    recognises at least two skills.
 * Returns [] when it cannot tell, and never throws: a job without requirements simply shows no bar.
 *
 * QUOTA is the CALLER's job: this function has no user context, so it cannot call `takeAiQuota`. Pass `guard`
 * (for example `async () => (await takeAiQuota(supabase, userId, "job_reqs", t)).ok`) and it is asked just
 * before the model call, and only when the techStack shortcut did not apply; `false` skips the AI.
 */
export async function extractRequirements(input: {
  title: string;
  description: string | null;
  techStack?: string[];
  level?: JobLevel;
  lang?: "bg" | "en";
  guard?: () => Promise<boolean>;
}): Promise<Requirement[]> {
  try {
    const fromStack = requirementsFromTechStack(input.techStack, input.level);
    if (fromStack.length > 0) return fromStack;

    const title = cleanText(input.title, MAX_TITLE_CHARS);
    const description = cleanText(input.description, MAX_DESCRIPTION_CHARS, true);
    if (!title && !description) return [];

    if (!input.guard || (await input.guard())) {
      try {
        const { system, prompt } = buildRequirementsPrompt({ title, description, level: input.level, lang: input.lang });
        const { output } = await withModelFallback(
          (model, abortSignal) =>
            generateText({ model, abortSignal, maxRetries: 1, output: Output.object({ schema: RequirementsSchema }), system, prompt }),
          { perModelMs: 12_000, totalMs: 20_000 },
        );
        const reqs = sanitizeRequirements(output.requirements, { level: input.level });
        if (reqs.length > 0) return reqs;
      } catch (err) {
        console.error("extractRequirements AI failed", err instanceof Error ? err.message.slice(0, 160) : "error");
      }
    }
    return keywordRequirements(`${title}\n${description}`, input.level);
  } catch {
    return [];
  }
}
