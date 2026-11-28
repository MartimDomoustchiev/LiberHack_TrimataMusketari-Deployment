import { MockLanguageModelV4 } from "ai/test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/learn/tutor/route";
import { normalizeSkill } from "@/lib/contracts";
import { DICTS } from "@/lib/i18n/dictionaries";
import type { LessonContent } from "@/lib/learn/api";
import { typed } from "./fixtures/v3/exercise-kinds";
import { mobileContext, runAsMobile } from "@/lib/mobile-context";

/**
 * The phone sends `Authorization: Bearer <access token>` instead of the website's cookies. The real mobile context
 * (an AsyncLocalStorage) is used, and the fakes for createClient() and getT() read it the way the real ones do, so a
 * test fails when the handler's language or sign-in check no longer runs inside it.
 */
const fakes = vi.hoisted(() => ({
  createClient: vi.fn(),
  createAdminClient: vi.fn(),
  isV3Enabled: vi.fn(),
  getModels: vi.fn(),
  takeAiQuota: vi.fn(),
  moderationError: vi.fn(),
  cookieLang: { value: "en" as "en" | "bg" },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/mobile-context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/mobile-context")>();
  return { ...actual, runAsMobile: vi.fn(actual.runAsMobile) };
});
vi.mock("@/lib/supabase/server", () => ({ createClient: fakes.createClient }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: fakes.createAdminClient }));
vi.mock("@/lib/contracts/flags", () => ({ isV3Enabled: fakes.isV3Enabled }));
vi.mock("@/lib/ai/model", () => ({ getModels: fakes.getModels }));
vi.mock("@/lib/ai/usage", () => ({ takeAiQuota: fakes.takeAiQuota }));
vi.mock("@/lib/moderation", () => ({ moderationError: fakes.moderationError }));
vi.mock("@/lib/i18n/server", async () => {
  const { DICTS } = await import("@/lib/i18n/dictionaries");
  const { mobileContext } = await import("@/lib/mobile-context");
  // like the real getLang(): the phone's language inside the mobile context, else the website's cookie
  return { getT: async () => {
    const lang = mobileContext()?.lang ?? fakes.cookieLang.value;
    return { lang, t: DICTS[lang] };
  } };
});

const lessonId = "7ca4f825-93ee-4d80-8a23-2a64b1eafcb3";
const userId = "d3b57905-a57b-47b2-81de-ff9829972993";
const content: LessonContent = {
  concepts: [{ tag: "layout", label: "Page layout", skill: normalizeSkill("CSS") }],
  sections: [{ id: "s1", heading: "Page flow", body: "Elements follow normal flow.", speakable: "Spoken page flow" }],
  exercise: [{
    id: "q1", concept: "layout", kind: "choice", prompt: "Which value creates a flex container?",
    options: ["float", "inline", "flex", "contents"], answer: 2, explain: "Flex establishes a flex formatting context.",
  }],
  sources: [],
};
const body = { lessonId, mode: "lesson", message: "What is page flow?" };

function post(headers: Record<string, string> = {}, payload: unknown = body) {
  return POST(new Request("http://localhost/api/learn/tutor", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(payload),
  }));
}

function readQuery(result: unknown) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    order: vi.fn(() => query),
    limit: vi.fn(() => query),
    maybeSingle: vi.fn(async () => result),
    returns: vi.fn(async () => result),
  };
  return query;
}

const stop = {
  type: "finish" as const,
  finishReason: { unified: "stop" as const, raw: undefined },
  usage: {
    inputTokens: { total: 8, noCache: 8, cacheRead: undefined, cacheWrite: undefined },
    outputTokens: { total: 4, text: 4, reasoning: undefined },
  },
};
const repliesWith = (text: string) => new MockLanguageModelV4({
  doStream: async () => ({
    stream: new ReadableStream({
      start(controller) {
        controller.enqueue({ type: "text-start", id: "r" });
        controller.enqueue({ type: "text-delta", id: "r", delta: text });
        controller.enqueue({ type: "text-end", id: "r" });
        controller.enqueue(stop);
        controller.close();
      },
    }),
  }),
});

/** The access token the handler's sign-in client was created for (undefined = the website's cookies). */
const clientTokens: (string | undefined)[] = [];

describe("POST /api/learn/tutor with an Authorization header (the phone app)", () => {
  const getUser = vi.fn();
  const insert = vi.fn();
  const quotaTokens: (string | undefined)[] = [];

  beforeEach(() => {
    vi.clearAllMocks();
    clientTokens.length = 0;
    quotaTokens.length = 0;
    fakes.cookieLang.value = "en";
    fakes.isV3Enabled.mockReturnValue(true);
    fakes.createClient.mockImplementation(async () => {
      clientTokens.push(mobileContext()?.token);
      return {
        auth: { getUser },
        from: (table: string) => ({
          profiles: readQuery({ data: { role: "youth" } }),
          path_lessons: readQuery({ data: { title: "CSS layouts", lang: "en", lesson_content: { ...content, exercise: [...content.exercise, typed] } } }),
          tutor_messages: readQuery({ data: [] }),
        })[table],
      };
    });
    fakes.createAdminClient.mockReturnValue({ from: () => ({ insert }) });
    fakes.takeAiQuota.mockImplementation(async () => {
      quotaTokens.push(mobileContext()?.token);
      return { ok: true };
    });
    fakes.moderationError.mockResolvedValue(null);
    fakes.getModels.mockReturnValue([repliesWith("Elements follow normal flow.")]);
    getUser.mockResolvedValue({ data: { user: { id: userId } }, error: null });
    insert.mockResolvedValue({ error: null });
  });

  it("runs the handler inside the mobile context with the token, and streams and saves the reply as for the website", async () => {
    const response = await post({ Authorization: "Bearer phone-token-1", "x-lang": "en" });

    expect(runAsMobile).toHaveBeenCalledExactlyOnceWith({ token: "phone-token-1", lang: "en", kinds: "closed" }, expect.any(Function));
    expect(clientTokens).toEqual(["phone-token-1"]);
    expect(quotaTokens).toEqual(["phone-token-1"]);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(await response.text()).toBe("Elements follow normal flow.");
    // the reply is saved after the handler has returned, with the service-role client and the user it captured
    expect(insert).toHaveBeenNthCalledWith(1, { user_id: userId, lesson_id: lessonId, message_role: "user", message_content: body.message });
    expect(insert).toHaveBeenNthCalledWith(2, {
      user_id: userId, lesson_id: lessonId, message_role: "assistant", message_content: "Elements follow normal flow.",
    });
  });

  it("answers in English for x-lang: en and in Bulgarian for anything else, whatever the website's cookie says", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: "bad jwt" } });
    for (const [header, lang] of [["en", "en"], ["bg", "bg"], ["EN", "bg"], ["fr", "bg"], ["", "bg"], [undefined, "bg"]] as const) {
      vi.mocked(runAsMobile).mockClear();
      fakes.cookieLang.value = lang === "en" ? "bg" : "en";
      const response = await post({ Authorization: "Bearer t", ...(header === undefined ? {} : { "x-lang": header }) });
      expect(vi.mocked(runAsMobile).mock.calls[0][0], `x-lang ${JSON.stringify(header)}`).toEqual({ token: "t", lang, kinds: "closed" });
      // getT() ran inside the context too: the error text has the phone's language
      expect(await response.json()).toEqual({ error: DICTS[lang].learn.tutor.signIn });
    }
  });

  it("only sends a new kind to the tutor for version 2 of the phone client or the website", async () => {
    const payload = { lessonId, mode: "exercise", questionId: typed.id, message: "Can you give me a hint?" };
    const legacy = await post({ Authorization: "Bearer t" }, payload);
    expect(legacy.status).toBe(400);
    expect(fakes.getModels).not.toHaveBeenCalled();
    const recent = await post({ Authorization: "Bearer t", "x-question-kinds": "2" }, payload);
    expect(recent.status).toBe(200);
    await recent.text();
    const website = await post({}, payload);
    expect(website.status).toBe(200);
    await website.text();
  });

  it("gives a bad or expired token the route's own 401 and reads nothing else", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: "invalid JWT", status: 401 } });
    const response = await post({ Authorization: "Bearer expired", "x-lang": "bg" });
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: DICTS.bg.learn.tutor.signIn });
    expect(getUser).toHaveBeenCalledTimes(1);
    expect(fakes.takeAiQuota).not.toHaveBeenCalled();
    expect(fakes.createAdminClient).not.toHaveBeenCalled();
    expect(fakes.getModels).not.toHaveBeenCalled();
  });

  it("answers 503 and does not throw when Supabase Auth cannot be reached for the token", async () => {
    getUser.mockRejectedValue(new Error("fetch failed"));
    const response = await post({ Authorization: "Bearer t", "x-lang": "en" });
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: DICTS.en.learn.tutor.unavailable });
  });

  it("adds no CORS headers: a native app does not need them", async () => {
    const response = await post({ Authorization: "Bearer t" });
    await response.text(); // finish the reply, so its save cannot leak into the next test
    expect([...response.headers.keys()].filter((name) => name.startsWith("access-control-"))).toEqual([]);
  });

  it("accepts the scheme in any letter case like the bridge, and extra spaces before the token", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    await post({ Authorization: "bearer lower" });
    await post({ Authorization: "Bearer   spaced" });
    expect(vi.mocked(runAsMobile).mock.calls.map(([context]) => context.token)).toEqual(["lower", "spaced"]);
  });

  it.each(["Bearer", "Bearer ", "Basic abc", "Bearer a b", "Token abc", "Bearerabc", "abc"])(
    "treats %j as no header: the cookie flow, outside the mobile context",
    async (authorization) => {
      fakes.cookieLang.value = "bg";
      getUser.mockResolvedValue({ data: { user: null }, error: null });
      const response = await post({ Authorization: authorization, "x-lang": "en" });
      expect(runAsMobile).not.toHaveBeenCalled();
      expect(clientTokens).toEqual([undefined]);
      expect(response.status).toBe(401);
      // the website's language (cookie), not the phone's x-lang header
      expect(await response.json()).toEqual({ error: DICTS.bg.learn.tutor.signIn });
    },
  );

  it("does not use the mobile context for a request without the header, and the full flow is unchanged", async () => {
    const response = await post();
    expect(runAsMobile).not.toHaveBeenCalled();
    expect(clientTokens).toEqual([undefined]);
    expect(quotaTokens).toEqual([undefined]);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("Elements follow normal flow.");
    expect(insert).toHaveBeenCalledTimes(2);
  });
});
