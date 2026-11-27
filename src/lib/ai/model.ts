import { google } from "@ai-sdk/google";

/**
 * Which model(s) the app uses, in order of preference.
 * - If GOOGLE_GENERATIVE_AI_API_KEY is set, Gemini is called directly:
 *   GEMINI_MODEL first, then each model in GEMINI_FALLBACK_MODEL (comma-separated) if it is overloaded or failing.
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
    return [...new Set(ids)].map((id) => google(id));
  }
  return [process.env.AI_MODEL ?? "anthropic/claude-sonnet-5.5"];
}

type Model = ReturnType<typeof getModels>[number];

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
    const remaining = totalMs - (Date.now() - started);
    if (remaining < 2_000) break;
    try {
      return await run(model, AbortSignal.timeout(Math.min(perModelMs, remaining)));
    } catch (err) {
      lastError = err;
      console.error("AI model failed, trying next if any:", err instanceof Error ? err.message.slice(0, 160) : err);
    }
  }
  throw lastError;
}
