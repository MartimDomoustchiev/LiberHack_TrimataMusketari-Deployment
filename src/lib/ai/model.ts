import { google } from "@ai-sdk/google";

/**
 * Which model(s) the app uses, in order of preference.
 * - If GOOGLE_GENERATIVE_AI_API_KEY is set, Gemini is called directly:
 *   GEMINI_MODEL first, then each model in GEMINI_FALLBACK_MODEL (comma-separated) if it is overloaded or failing.
 *   If AI_GATEWAY_API_KEY is also set, the gateway model (AI_MODEL) is tried last.
 * - Otherwise a plain "provider/model" string is routed through the Vercel AI Gateway
 *   (needs AI_GATEWAY_API_KEY, or the OIDC token on Vercel).
 */
export function getModels() {
  if (process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    const backups = (process.env.GEMINI_FALLBACK_MODEL ?? "gemini-3.5-flash,gemini-3.6-flash")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    const ids = [process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite", ...backups];
    const gemini = [...new Set(ids)].map((id) => google(id));
    // Optional last resort when Gemini is overloaded or out of free-tier quota.
    return process.env.AI_GATEWAY_API_KEY ? [...gemini, process.env.AI_MODEL ?? "anthropic/claude-sonnet-5.5"] : gemini;
  }
  return [process.env.AI_MODEL ?? "anthropic/claude-sonnet-5.5"];
}

type Model = ReturnType<typeof getModels>[number];

const cooldownUntil = new Map<string, number>();

function modelKey(model: Model): string {
  return typeof model === "string" ? model : model.modelId;
}

/**
 * A model that says it's out of quota is skipped for a while instead of being retried on every
 * request: 10 minutes when the daily quota or credits are used up, 1 minute for per-minute limits.
 */
export function cooldownMs(err: unknown): number {
  const text = err instanceof Error ? `${err.message} ${String((err as { cause?: unknown }).cause ?? "")}` : String(err);
  if (/per.?day|daily|prepayment credits|billing|insufficient.?(credit|fund)/i.test(text)) return 10 * 60 * 1000;
  if (/quota|rate.?limit|429|too many requests|resource.?exhausted/i.test(text)) return 60 * 1000;
  return 0;
}

/**
 * Runs `run` with each configured model until one succeeds, within a time budget, so an
 * overloaded provider never leaves a page hanging. Throws the last error if all fail;
 * callers then use their non-AI fallback.
 */
export async function withModelFallback<T>(
  run: (model: Model, abortSignal: AbortSignal) => Promise<T>,
  { perModelMs = 15_000, totalMs = 30_000 } = {},
): Promise<T> {
  const started = Date.now();
  let lastError: unknown = new Error("AI time budget exceeded");
  for (const model of getModels()) {
    const key = modelKey(model);
    if ((cooldownUntil.get(key) ?? 0) > Date.now()) continue;
    const remaining = totalMs - (Date.now() - started);
    if (remaining < 2_000) break;
    try {
      return await run(model, AbortSignal.timeout(Math.min(perModelMs, remaining)));
    } catch (err) {
      lastError = err;
      const wait = cooldownMs(err);
      if (wait) cooldownUntil.set(key, Date.now() + wait);
      console.error(`AI model ${key} failed, trying next if any:`, err instanceof Error ? err.message.slice(0, 160) : err);
    }
  }
  throw lastError;
}
