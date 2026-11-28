import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { claudeModelFor, generateStructured, hasServerFallback, resetClaudeCooldowns, type ClaudeClient, type StructuredOptions } from "@/lib/ai/claude";

const Schema = z.object({ steps: z.array(z.object({ title: z.string() })) });
const req = { task: "path" as const, system: "You plan careers.", prompt: "Dream: nurse", schema: Schema };
const env = { ANTHROPIC_API_KEY: "test-key" };

function fakeClient(response: Record<string, unknown>) {
  const parse = vi.fn(async () => response);
  return { client: { beta: { messages: { parse } } } as unknown as ClaudeClient, parse };
}

const geminiFallback = vi.fn(async () => ({ output: { steps: [{ title: "from gemini" }] }, via: "gemini" as const, model: "gemini-test" }));
const fallback = geminiFallback as unknown as NonNullable<StructuredOptions["fallback"]>;

afterEach(() => {
  resetClaudeCooldowns();
  geminiFallback.mockClear();
  vi.restoreAllMocks();
});

describe("claudeModelFor", () => {
  it("uses Haiku 5.5 for the path and Sonnet 5.5 for lessons, with overrides", () => {
    expect(claudeModelFor("path", env)).toBe("claude-haiku-5-5");
    expect(claudeModelFor("lesson", env)).toBe("claude-sonnet-5-5");
    expect(claudeModelFor("lesson", { ...env, CLAUDE_LESSON_MODEL: " claude-opus-5-5 " })).toBe("claude-opus-5-5");
  });

  it("sends Anthropic's server-side fallback to every model except Haiku", () => {
    expect(hasServerFallback("claude-haiku-5-5")).toBe(false);
    expect(hasServerFallback("claude-sonnet-5-5")).toBe(true);
    expect(hasServerFallback("claude-opus-5-5")).toBe(true);
  });

  it("returns null without an Anthropic key", () => {
    expect(claudeModelFor("path", {})).toBeNull();
    expect(claudeModelFor("path", { ANTHROPIC_API_KEY: "  " })).toBeNull();
  });
});

describe("generateStructured", () => {
  it("returns Claude's parsed output and sends no sampling, thinking or forced-tool parameters", async () => {
    const { client, parse } = fakeClient({ stop_reason: "end_turn", parsed_output: { steps: [{ title: "Learn anatomy" }] } });
    const result = await generateStructured(req, { client, env, fallback });
    expect(result).toEqual({ output: { steps: [{ title: "Learn anatomy" }] }, via: "claude", model: "claude-haiku-5-5" });
    expect(geminiFallback).not.toHaveBeenCalled();

    const [params, options] = parse.mock.calls[0] as unknown as [Record<string, unknown>, Record<string, unknown>];
    expect(params.model).toBe("claude-haiku-5-5");
    expect((params.output_config as { effort: string }).effort).toBe("high");
    // Haiku has no server-side fallback, so neither the beta nor the parameter is sent
    for (const banned of ["temperature", "top_p", "top_k", "thinking", "tool_choice", "tools", "fallbacks", "betas"]) expect(params).not.toHaveProperty(banned);
    expect(options).toMatchObject({ maxRetries: 1 });
  });

  it("writes lessons with Sonnet 5.5 at medium effort, with the server-side fallback", async () => {
    const { client, parse } = fakeClient({ stop_reason: "end_turn", parsed_output: { steps: [] } });
    const result = await generateStructured({ ...req, task: "lesson" }, { client, env, fallback });
    expect(result.model).toBe("claude-sonnet-5-5");
    const [params] = parse.mock.calls[0] as unknown as [Record<string, unknown>];
    expect(params.model).toBe("claude-sonnet-5-5");
    expect((params.output_config as { effort: string }).effort).toBe("medium");
    expect(params.fallbacks).toBe("default");
    expect(params.betas).toEqual(["server-side-fallback-2026-07-01"]);
  });

  it("falls back to Gemini when Claude refuses, runs out of tokens or returns nothing parsable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (const response of [
      { stop_reason: "refusal", stop_details: { category: "bio" }, parsed_output: null },
      { stop_reason: "max_tokens", parsed_output: { steps: [] } },
      { stop_reason: "end_turn", parsed_output: null },
    ]) {
      const { client } = fakeClient(response);
      const result = await generateStructured(req, { client, env, fallback });
      expect(result.via).toBe("gemini");
    }
    expect(geminiFallback).toHaveBeenCalledTimes(3);
  });

  it("goes straight to Gemini without an Anthropic key", async () => {
    const { client, parse } = fakeClient({ stop_reason: "end_turn", parsed_output: { steps: [] } });
    const result = await generateStructured(req, { client, env: {}, fallback });
    expect(result.via).toBe("gemini");
    expect(parse).not.toHaveBeenCalled();
  });

  it("skips Claude for a while after a quota error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const parse = vi.fn(async () => { throw new Error("429 rate limit exceeded"); });
    const client = { beta: { messages: { parse } } } as unknown as ClaudeClient;
    await generateStructured(req, { client, env, fallback });
    await generateStructured(req, { client, env, fallback });
    expect(parse).toHaveBeenCalledTimes(1);
    expect(geminiFallback).toHaveBeenCalledTimes(2);
  });

  it("throws when Gemini fails too, so the caller can use its non-AI fallback", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { client } = fakeClient({ stop_reason: "refusal", parsed_output: null });
    const failing = (async () => { throw new Error("all models down"); }) as unknown as NonNullable<StructuredOptions["fallback"]>;
    await expect(generateStructured(req, { client, env, fallback: failing })).rejects.toThrow("all models down");
  });
});
