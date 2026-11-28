import { streamText } from "ai";
import { getModels } from "@/lib/ai/model";
import { takeAiQuota } from "@/lib/ai/usage";
import { isV3Enabled } from "@/lib/contracts/flags";
import { getT, type Lang } from "@/lib/i18n/server";
import { parseLessonContent } from "@/lib/learn/content";
import { exerciseForClient } from "@/lib/learn/questions";
import { isNotReady } from "@/lib/learn/save";
import { buildTutorPrompt, parseTutorRequest, TUTOR_HISTORY_LIMIT, type TutorHistoryMessage } from "@/lib/learn/tutor";
import { clientQuestionKinds, questionKindsFromHeaders, runAsMobile } from "@/lib/mobile-context";
import { moderationError } from "@/lib/moderation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

function errorResponse(status: number, error: string) {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

async function* replyChunks(prompt: { system: string; prompt: string }, signal: AbortSignal) {
  for (const model of getModels()) {
    signal.throwIfAborted();
    let emitted = false;
    let finished = false;

    try {
      const { stream } = streamText({
        ...prompt,
        model,
        abortSignal: signal,
        maxRetries: 0,
        maxOutputTokens: 1200,
        timeout: { firstChunkMs: 10_000, totalMs: 20_000 },
        onError: () => console.warn("[tutor] model stream failed"),
      });
      for await (const part of stream) {
        if (part.type === "text-delta" && part.text && (emitted || part.text.trim())) {
          emitted = true;
          yield part.text;
        }
        if (part.type === "error" || part.type === "abort") throw new Error("Tutor model stream failed");
        if (part.type === "finish") finished = part.finishReason === "stop" || part.finishReason === "length";
      }
      if (emitted && finished) return;
      throw new Error("Tutor model did not finish a reply");
    } catch (error) {
      // Once text has reached the learner, a different model would start a second answer mid-reply.
      if (emitted || signal.aborted) throw error;
    }
  }
  throw new Error("No tutor model returned a reply");
}

async function handle(request: Request) {
  const { t } = await getT();
  const copy = t.learn.tutor;
  if (!isV3Enabled()) return errorResponse(404, copy.off);

  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return errorResponse(400, copy.invalidRequest);
  }
  const input = parseTutorRequest(await request.json().catch(() => null));
  if (!input) return errorResponse(400, copy.invalidRequest);

  const readError = (code: string | undefined) => errorResponse(503, isNotReady(code) ? copy.notReady : copy.unavailable);

  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return errorResponse(401, copy.signIn);

    const profile = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profile.error) return readError(profile.error.code);
    if (profile.data?.role !== "youth" && profile.data?.role !== "experienced") return errorResponse(403, copy.forbidden);

    const lesson = await supabase.from("path_lessons")
      .select("title, lang, lesson_content")
      .eq("id", input.lessonId)
      .eq("user_id", user.id)
      .maybeSingle<{ title: string; lang: Lang; lesson_content: unknown }>();
    if (lesson.error) return readError(lesson.error.code);
    const content = parseLessonContent(lesson.data?.lesson_content);
    if (!lesson.data || !content) return errorResponse(404, copy.lessonNotFound);

    const history = await supabase.from("tutor_messages")
      .select("message_role, message_content")
      .eq("lesson_id", input.lessonId)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(TUTOR_HISTORY_LIMIT)
      .returns<{ message_role: TutorHistoryMessage["role"]; message_content: string }[]>();
    if (history.error) return readError(history.error.code);
    const prompt = buildTutorPrompt({
      request: input,
      lesson: {
        title: lesson.data.title, lang: lesson.data.lang,
        content: { ...content, exercise: exerciseForClient(content.exercise, clientQuestionKinds()) },
      },
      history: (history.data ?? []).reverse().map(({ message_role, message_content }) => ({
        role: message_role,
        content: message_content,
      })),
    });
    if (!prompt) return errorResponse(400, copy.invalidContext);

    // Check the quota before moderation, which can also call a model.
    const quota = await takeAiQuota(supabase, user.id, "tutor", t);
    if (!quota.ok) return errorResponse(429, quota.message);
    const blocked = await moderationError(t, [input.message]);
    if (blocked) return errorResponse(400, blocked);

    const admin = createAdminClient();
    const saveMessage = (role: TutorHistoryMessage["role"], message: string) => admin.from("tutor_messages").insert({
      user_id: user.id,
      lesson_id: input.lessonId,
      message_role: role,
      message_content: message,
    });
    const saved = await saveMessage("user", input.message);
    if (saved.error) return readError(saved.error.code);

    const cancel = new AbortController();
    const signal = AbortSignal.any([request.signal, cancel.signal, AbortSignal.timeout(40_000)]);
    const reply = replyChunks(prompt, signal);
    // Wait for the first chunk so a failed model chain can still return a JSON error.
    const first = await reply.next();
    if (first.done) return errorResponse(503, copy.unavailable);

    let answer = first.value;
    const stream = new ReadableStream<string>({
      start(controller) {
        controller.enqueue(first.value);
      },
      async pull(controller) {
        try {
          const next = await reply.next();
          if (next.done) {
            signal.throwIfAborted();
            const { error } = await saveMessage("assistant", answer);
            if (error) throw new Error("Tutor reply could not be saved");
            controller.close();
          } else {
            answer += next.value;
            controller.enqueue(next.value);
          }
        } catch {
          controller.error(new Error(copy.interrupted));
        }
      },
      async cancel() {
        cancel.abort();
        await reply.return(undefined);
      },
    });
    return new Response(stream.pipeThrough(new TextEncoderStream()), {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
        "X-Content-Type-Options": "nosniff",
        "X-Accel-Buffering": "no",
      },
    });
  } catch {
    return errorResponse(503, copy.unavailable);
  }
}

/**
 * The website sends its cookie session. The phone app has no cookies and sends its Supabase access token instead
 * (`Authorization: Bearer ...`), as it does for /api/mobile: then the whole handler (language, sign-in check,
 * reads) runs as that token's user. A bad or expired token fails the handler's own sign-in check with its 401.
 * No CORS headers: a native app does not need them.
 */
export function POST(request: Request) {
  const token = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return handle(request);

  const lang = request.headers.get("x-lang") === "en" ? "en" : "bg";
  // The reply stream and its saves only use values captured inside handle() and the service-role client, so they do
  // not need the mobile context after handle() has returned.
  return runAsMobile({ token, lang, kinds: questionKindsFromHeaders(request.headers) }, () => handle(request));
}
