import { google } from "@ai-sdk/google";

/**
 * Which model(s) the app uses, in order of preference.
 * - If GOOGLE_GENERATIVE_AI_API_KEY is set, Gemini is called directly:
 *   GEMINI_MODEL first, then GEMINI_FALLBACK_MODEL if the first is overloaded or failing.
 * - Otherwise a plain "provider/model" string is routed through the Vercel AI Gateway
 *   (needs AI_GATEWAY_API_KEY, or the OIDC token on Vercel).
 */
export function getModels() {
  if (process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    const ids = [
      process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite",
      process.env.GEMINI_FALLBACK_MODEL ?? "gemini-2.5-flash-lite",
    ];
    return [...new Set(ids)].map((id) => google(id));
  }
  return [process.env.AI_MODEL ?? "anthropic/claude-sonnet-5.5"];
}

type Model = ReturnType<typeof getModels>[number];

/** Runs `run` with each configured model until one succeeds. Throws the last error if all fail. */
export async function withModelFallback<T>(run: (model: Model) => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (const model of getModels()) {
    try {
      return await run(model);
    } catch (err) {
      lastError = err;
      console.error("AI model failed, trying next if any:", err instanceof Error ? err.message.slice(0, 160) : err);
    }
  }
  throw lastError;
}
