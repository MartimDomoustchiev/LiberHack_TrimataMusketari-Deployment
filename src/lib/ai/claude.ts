import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { generateText, Output } from "ai";
import type { z } from "zod";
import { cooldownMs, withModelFallback } from "./model";

/**
 * Claude for the learning path (ALE-1). Two jobs, two models (the team's choice; override with env vars):
 * - "path": the whole path skeleton, once per path -> Claude Haiku 5.5 at high effort
 * - "lesson": lesson text and exercises, once per lesson and language -> Claude Sonnet 5.5 at medium effort
 *
 * Calls go through the official Anthropic SDK with native structured output (`output_config.format`).
 * These models reject forced tool calls and sampling parameters (temperature etc.), so neither is sent,
 * and `thinking` is left out (it is always on; `effort` sets how much).
 * If Claude is not configured, refuses, or fails, the same request goes to the existing Gemini chain.
 */

export type ClaudeTask = "path" | "lesson" | "moderation" | "grade" | "cv" | "learn";
export type Effort = "low" | "medium" | "high";

export const CLAUDE_DEFAULT_MODEL: Record<ClaudeTask, string> = {
  path: "claude-haiku-5-5",
  lesson: "claude-sonnet-5-5",
  // The second opinion when Gemini is unavailable: one tiny yes/no classification on every save, so the fastest model.
  moderation: "claude-haiku-5-5",
  grade: "claude-haiku-5-5",
  cv: "claude-haiku-5-5",
  // "What to learn" for one job: Haiku 5.5 at high effort (the team's choice for reports on a single post)
  learn: "claude-haiku-5-5",
};

const MODEL_ENV: Record<ClaudeTask, string> = {
  path: "CLAUDE_PATH_MODEL",
  lesson: "CLAUDE_LESSON_MODEL",
  moderation: "CLAUDE_MODERATION_MODEL",
  grade: "CLAUDE_GRADE_MODEL",
  cv: "CLAUDE_CV_MODEL",
  learn: "CLAUDE_LEARN_MODEL",
};

/**
 * Whether the model has Anthropic's server-side refusal fallback. Haiku has none: with `fallbacks: "default"` a decline
 * just stays declined and an explicit list is rejected, so it isn't sent. Our own Gemini fallback covers declines either way.
 */
export function hasServerFallback(model: string): boolean {
  return !model.startsWith("claude-haiku");
}

const DEFAULT_EFFORT: Record<ClaudeTask, Effort> = { path: "high", lesson: "medium", moderation: "low", grade: "low", cv: "high", learn: "high" };
/** Moderation runs while a person waits to save a text: no retry, and thinking has to fit in a small token budget. */
const DEFAULT_RETRIES: Record<ClaudeTask, number> = { path: 1, lesson: 1, moderation: 0, grade: 1, cv: 1, learn: 1 };
const DEFAULT_MAX_TOKENS: Record<ClaudeTask, number> = { path: 16_000, lesson: 16_000, moderation: 2_000, grade: 2_000, cv: 8_000, learn: 6_000 };
const DEFAULT_BUDGET_MS: Record<ClaudeTask, { claudeMs: number; totalMs: number }> = {
  path: { claudeMs: 120_000, totalMs: 150_000 },
  lesson: { claudeMs: 45_000, totalMs: 70_000 },
  moderation: { claudeMs: 6_000, totalMs: 8_000 },
  grade: { claudeMs: 15_000, totalMs: 25_000 },
  cv: { claudeMs: 90_000, totalMs: 120_000 },
  learn: { claudeMs: 60_000, totalMs: 90_000 },
};

type Env = Record<string, string | undefined>;

/** The Claude model for a task, or null when no Anthropic key is set (then only Gemini is used). */
export function claudeModelFor(task: ClaudeTask, env: Env = process.env): string | null {
  if (!env.ANTHROPIC_API_KEY?.trim()) return null;
  return env[MODEL_ENV[task]]?.trim() || CLAUDE_DEFAULT_MODEL[task];
}

export type StructuredRequest<S extends z.ZodType> = {
  task: ClaudeTask;
  system: string;
  prompt: string;
  schema: S;
  effort?: Effort;
  maxTokens?: number;
  /**
   * What a Claude refusal means. Default "fallback": try Gemini (a refusal on a lesson is just a failed attempt).
   * "throw": raise ClaudeRefused at once, for callers where a refusal is an answer (moderation: text Claude won't touch
   * must not slip through as "unavailable").
   */
  onRefusal?: "fallback" | "throw";
};

export type StructuredResult<T> = { output: T; via: "claude" | "gemini"; model: string };

/** The part of the Anthropic client this module uses, so tests can pass a fake. */
export type ClaudeClient = { beta: { messages: { parse: Anthropic["beta"]["messages"]["parse"] } } };

export type StructuredOptions = {
  client?: ClaudeClient;
  env?: Env;
  claudeMs?: number;
  totalMs?: number;
  /** Replaces the Gemini fallback (tests). */
  fallback?: <S extends z.ZodType>(req: StructuredRequest<S>, budgetMs: number) => Promise<StructuredResult<z.infer<S>>>;
};

class ClaudeUnusable extends Error {}

/** Claude declined the request for safety reasons. `category` is Anthropic's, when it gave one. */
export class ClaudeRefused extends Error {
  constructor(readonly category: string | null) {
    super(`refused (${category ?? "no category"})`);
  }
}

const cooldownUntil = new Map<string, number>();

function claudeCooldownMs(err: unknown): number {
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) return 10 * 60 * 1000;
  if (err instanceof Anthropic.RateLimitError) return 60 * 1000;
  return cooldownMs(err);
}

let sharedClient: Anthropic | null = null;
function defaultClient(env: Env): Anthropic {
  sharedClient ??= new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  return sharedClient;
}

/** One text response from Haiku, with no retries or fallback. */
export async function askHaiku(system: string, prompt: string, timeoutMs: number): Promise<string> {
  const response = await defaultClient(process.env).messages.create({
    model: "claude-haiku-5-5",
    system,
    messages: [{ role: "user", content: prompt }],
    max_tokens: 2_000,
    output_config: { effort: "low" },
  }, { timeout: timeoutMs, signal: AbortSignal.timeout(timeoutMs), maxRetries: 0 });
  if (response.stop_reason !== "end_turn") throw new ClaudeUnusable("incomplete response");
  return response.content.flatMap(block => block.type === "text" ? [block.text] : []).join("");
}

async function viaClaude<S extends z.ZodType>(
  client: ClaudeClient, model: string, req: StructuredRequest<S>, timeoutMs: number,
): Promise<z.infer<S>> {
  const response = await client.beta.messages.parse(
    {
      model,
      max_tokens: req.maxTokens ?? DEFAULT_MAX_TOKENS[req.task],
      system: req.system,
      messages: [{ role: "user", content: req.prompt }],
      output_config: { effort: req.effort ?? DEFAULT_EFFORT[req.task], format: betaZodOutputFormat(req.schema) },
      // A safety decline is re-run server-side on the model Anthropic recommends for that category (not on Haiku).
      ...(hasServerFallback(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    },
    {
      timeout: timeoutMs,
      maxRetries: DEFAULT_RETRIES[req.task],
      // One deadline covers both Anthropic attempts so Gemini still has time to run.
      ...(req.task === "grade" ? { signal: AbortSignal.timeout(timeoutMs) } : {}),
    },
  );
  if (response.stop_reason === "refusal") throw new ClaudeRefused(response.stop_details?.category ?? null);
  if (response.stop_reason === "max_tokens") throw new ClaudeUnusable("ran out of output tokens");
  if (response.parsed_output === null || response.parsed_output === undefined) throw new ClaudeUnusable("no parsable output");
  return response.parsed_output as z.infer<S>;
}

/** The existing Gemini chain (src/lib/ai/model.ts), with the same schema. */
async function viaGemini<S extends z.ZodType>(req: StructuredRequest<S>, budgetMs: number): Promise<StructuredResult<z.infer<S>>> {
  let used = "";
  const { output } = await withModelFallback(
    (model, abortSignal) => {
      used = typeof model === "string" ? model : model.modelId;
      return generateText({
        model,
        abortSignal,
        maxRetries: 1,
        output: Output.object({ schema: req.schema }),
        system: req.system,
        prompt: req.prompt,
      });
    },
    { perModelMs: Math.min(30_000, budgetMs), totalMs: budgetMs },
  );
  return { output: output as z.infer<S>, via: "gemini", model: used };
}

/**
 * Structured output from Claude, falling back to Gemini. Throws only when every model failed;
 * callers then use their non-AI fallback, so the user never gets a blank page.
 * The returned object matches the schema's shape; callers still sanitize it (clamp lengths, drop unknown ids).
 */
export async function generateStructured<S extends z.ZodType>(
  req: StructuredRequest<S>, opts: StructuredOptions = {},
): Promise<StructuredResult<z.infer<S>>> {
  const env = opts.env ?? process.env;
  const budget = DEFAULT_BUDGET_MS[req.task];
  const totalMs = opts.totalMs ?? budget.totalMs;
  const started = Date.now();
  const model = claudeModelFor(req.task, env);

  if (model && (cooldownUntil.get(model) ?? 0) <= Date.now()) {
    try {
      const output = await viaClaude(opts.client ?? defaultClient(env), model, req, Math.min(opts.claudeMs ?? budget.claudeMs, totalMs));
      return { output, via: "claude", model };
    } catch (err) {
      if (err instanceof ClaudeRefused && req.onRefusal === "throw") throw err;
      const wait = claudeCooldownMs(err);
      if (wait) cooldownUntil.set(model, Date.now() + wait);
      console.error(`[claude] ${model} failed for ${req.task}, falling back to Gemini:`, err instanceof Error ? err.message.slice(0, 160) : err);
    }
  }

  const remaining = Math.max(req.task === "grade" ? 0 : 10_000, totalMs - (Date.now() - started));
  return (opts.fallback ?? viaGemini)(req, remaining);
}

/** Test-only: forget cooldowns between tests. */
export function resetClaudeCooldowns(): void {
  cooldownUntil.clear();
}
