import { describe, expect, it, vi } from "vitest";
import { guardAction, isNextControlFlow } from "@/lib/linkedin/guard-action";

describe("guardAction: a rejected server action becomes a calm message, not a blank page", () => {
  const form = new FormData();

  it("passes the action's own answer through untouched", async () => {
    const action = vi.fn(async () => ({ ok: true, message: "done" }));
    const guarded = guardAction(action, "FALLBACK");
    expect(await guarded(undefined, form)).toEqual({ ok: true, message: "done" });
    expect(action).toHaveBeenCalledWith(undefined, form);
    expect(await guardAction(async () => ({ error: "own error" }), "FALLBACK")(undefined, form)).toEqual({ error: "own error" });
  });

  it("answers with the fallback text when the action is killed (timeout), loses the network or throws", async () => {
    const failures: unknown[] = [
      new Error("An unexpected response was received from the server."),
      new TypeError("Failed to fetch"),
      Object.assign(new Error("Server Components render error"), { digest: "1234567890" }), // a masked production error
      "a string",
      undefined,
    ];
    for (const failure of failures) {
      const guarded = guardAction(async () => Promise.reject(failure), "FALLBACK");
      expect(await guarded(undefined, form)).toEqual({ error: "FALLBACK" });
    }
  });

  it("shows nothing from the error: it could echo the input", async () => {
    const guarded = guardAction(async () => Promise.reject(new Error("SECRET-TOKEN ivan-test-example")), "FALLBACK");
    expect(JSON.stringify(await guarded(undefined, form))).not.toMatch(/SECRET-TOKEN|ivan-test-example/);
  });

  it("never swallows Next.js redirects and not-found: they must reach Next.js", async () => {
    const redirect = Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/login;307;" });
    const notFound = Object.assign(new Error("NEXT_HTTP_ERROR_FALLBACK;404"), { digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    const oldNotFound = Object.assign(new Error("NEXT_NOT_FOUND"), { digest: "NEXT_NOT_FOUND" });
    for (const control of [redirect, notFound, oldNotFound]) {
      expect(isNextControlFlow(control)).toBe(true);
      await expect(guardAction(async () => Promise.reject(control), "FALLBACK")(undefined, form)).rejects.toBe(control);
    }
    for (const other of [new Error("x"), { digest: 5 }, { digest: "OTHER" }, null, "NEXT_REDIRECT"]) expect(isNextControlFlow(other)).toBe(false);
  });
});
