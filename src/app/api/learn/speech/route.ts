import { takeAiQuota } from "@/lib/ai/usage";
import { isV3Enabled } from "@/lib/contracts/flags";
import { getT } from "@/lib/i18n/server";
import { audioFromInteraction, readableText, SPEECH_ATTEMPT_MS, SPEECH_ENDPOINT, speechModels, speechRequest } from "@/lib/learn/speech";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

function errorResponse(status: number, error: string) {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Reads a piece of a lesson aloud with the server's voice, as WAV. Only for people whose device has no voice of its own
 * (the client decides). Learners only, and each read counts in the AI quota like any other model call.
 */
export async function POST(request: Request) {
  if (!isV3Enabled()) return errorResponse(404, "not found");
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return errorResponse(400, "invalid request");
  }
  const body = await request.json().catch(() => null) as { text?: unknown } | null;
  const text = readableText(body?.text);
  if (!text) return errorResponse(400, "invalid request");

  const { t } = await getT();
  const busy = () => errorResponse(503, t.learn.voice.aiBusy);
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!apiKey) return busy();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return errorResponse(401, "sign in");
  const profile = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile.data?.role !== "youth" && profile.data?.role !== "experienced") return errorResponse(403, "forbidden");

  const quota = await takeAiQuota(supabase, user.id, "speech", t);
  if (!quota.ok) return errorResponse(429, quota.message);

  // one request per model, in order: a model that is unknown, busy or silent hands over to the next one
  for (const model of speechModels()) {
    let response: Response;
    try {
      response = await fetch(SPEECH_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify(speechRequest(text, model)),
        signal: AbortSignal.timeout(SPEECH_ATTEMPT_MS),
      });
    } catch {
      console.warn("[speech] could not reach", model);
      continue;
    }
    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).slice(0, 300);
      console.warn("[speech]", model, "answered", response.status, detail);
      continue;
    }
    const audio = audioFromInteraction(await response.json().catch(() => null));
    if (audio) {
      return new Response(audio as BodyInit, { headers: { "Content-Type": "audio/wav", "Cache-Control": "private, no-store" } });
    }
    console.warn("[speech]", model, "answered without audio");
  }
  return busy();
}
