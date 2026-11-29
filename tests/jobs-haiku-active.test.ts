import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askHaiku } from "@/lib/ai/claude";
import type { ExternalJob } from "@/lib/contracts";
import { checkActiveJobs } from "@/lib/jobs/haiku-active";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/ai/claude", () => ({ askHaiku: vi.fn() }));

const model = vi.mocked(askHaiku);
const first: ExternalJob = {
  url: "https://dev.bg/jobs/1", title: "Developer", company: "Example", city: "Sofia", source: "dev.bg",
  sourceJobId: "first", postedAt: "2026-11-15", validThrough: "2026-11-29", description: "X".repeat(700),
  salaryText: "€2,000", techStack: ["React"],
};
const second = { ...first, url: "https://dev.bg/jobs/2" };
const today = "2026-11-29";

beforeEach(() => {
  model.mockReset();
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Haiku availability check", () => {
  it("sends one minimal Sofia-dated batch and returns the URLs marked active", async () => {
    model.mockResolvedValue('[{"index":1,"active":true},{"index":0,"active":false}]');
    expect(await checkActiveJobs([first, second], today)).toEqual(new Set([second.url]));
    expect(model).toHaveBeenCalledTimes(1);
    const [, prompt, milliseconds] = model.mock.calls[0];
    expect(milliseconds).toBe(20_000);
    expect(JSON.parse(prompt)).toMatchObject({ today, jobs: [{ index: 0 }, { index: 1 }] });
    expect(JSON.parse(prompt).jobs[0]).toEqual({
      index: 0, title: first.title, company: first.company, city: first.city, source: first.source,
      postedAt: first.postedAt, validThrough: first.validThrough, description: "X".repeat(500),
    });
  });

  it("ignores unknown or ill-typed indices and keeps jobs with missing or conflicting verdicts", async () => {
    model.mockResolvedValue(JSON.stringify([
      { index: -1, active: false }, { index: 20, active: false }, { index: "1", active: false }, null,
      { index: 0, active: false }, { index: 0, active: true }, { index: 1, active: "false" },
    ]));
    expect(await checkActiveJobs([first, second], today)).toEqual(new Set([first.url, second.url]));
  });

  it.each(["not json", '{"active":[]}'])("falls back on an unusable response", async (output) => {
    model.mockResolvedValue(output);
    expect(await checkActiveJobs([first], today)).toBeNull();
    expect(console.warn).toHaveBeenCalledTimes(1);
  });

  it("returns null and logs a fixed message on model failure", async () => {
    model.mockRejectedValue(new Error("sensitive error details"));
    expect(await checkActiveJobs([first], today)).toBeNull();
    expect(console.warn).toHaveBeenCalledExactlyOnceWith("[job activity] Availability check failed");
  });

  it("skips the model when the key is absent", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", undefined);
    expect(await checkActiveJobs([first], today)).toBeNull();
    expect(model).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledTimes(1);
  });
});
