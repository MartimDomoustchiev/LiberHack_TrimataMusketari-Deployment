import { beforeEach, describe, expect, it, vi } from "vitest";
import { educateMeForJob } from "@/app/actions/learn";
import { takeAiQuota } from "@/lib/ai/usage";
import { isV3Enabled } from "@/lib/contracts/flags";
import { DICTS } from "@/lib/i18n/dictionaries";
import { getT } from "@/lib/i18n/server";
import { requireUser } from "@/lib/session";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/ai/claude", () => ({ generateStructured: vi.fn() }));
vi.mock("@/lib/ai/usage", () => ({ takeAiQuota: vi.fn() }));
vi.mock("@/lib/contracts/flags", () => ({ isV3Enabled: vi.fn() }));
vi.mock("@/lib/i18n/server", () => ({ getT: vi.fn() }));
vi.mock("@/lib/moderation", () => ({ moderationError: vi.fn(async () => null) }));
vi.mock("@/lib/openalex", () => ({ getOpenAlex: vi.fn() }));
vi.mock("@/lib/session", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

const jobId = "11111111-1111-4111-8111-111111111111";
const job = { title: "Junior React developer", job_level: "junior", requirements: [{ skill: "react", label: "React", weight: 3, minLevel: 60 }], job_source: "role", company: null, city: null, url: null };

type Reply = { data?: unknown; error?: { code: string } | null; count?: number | null };

/** A Supabase client whose queries answer from a per-table list of replies, in order. */
function client(replies: Record<string, Reply[]>) {
  const queues = new Map(Object.entries(replies).map(([table, list]) => [table, [...list]]));
  const from = vi.fn((table: string) => {
    const reply = queues.get(table)?.shift();
    if (!reply) throw new Error(`Unexpected query to ${table}`);
    const result = Promise.resolve({ data: reply.data ?? null, error: reply.error ?? null, count: reply.count ?? null });
    const builder: Record<string, unknown> = { maybeSingle: () => result, single: () => result, then: result.then.bind(result) };
    for (const m of ["select", "eq", "limit", "order", "range", "returns"]) builder[m] = vi.fn(() => builder);
    return builder;
  });
  return { from };
}

function useUser(supabase: ReturnType<typeof client>) {
  vi.mocked(requireUser).mockResolvedValue({ supabase, user: { id: "user-1" }, profile: { role: "youth" } } as unknown as Awaited<ReturnType<typeof requireUser>>);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getT).mockResolvedValue({ lang: "en", t: DICTS.en });
  vi.mocked(isV3Enabled).mockReturnValue(true);
  // Stops the flow right after the confirmation check, so the test needs no AI or saving.
  vi.mocked(takeAiQuota).mockResolvedValue({ ok: false, message: "quota used up" });
});

describe("educateMeForJob with a v2 path (FOLLOWUPS.md #16)", () => {
  it("asks for confirmation before replacing a v2 path that has steps", async () => {
    useUser(client({
      job_profiles: [{ data: job }],
      paths: [{ data: { id: "path-1" } }],
      path_chapters: [{ data: [] }],
      path_steps: [{ count: 4 }],
    }));
    await expect(educateMeForJob(jobId)).resolves.toEqual({ ok: false, error: DICTS.en.learn.voice.job.confirmReplace, confirmReplace: true });
    expect(takeAiQuota).not.toHaveBeenCalled();
  });

  it("goes ahead after the user confirms", async () => {
    useUser(client({ job_profiles: [{ data: job }], paths: [{ data: { id: "path-1" } }], path_chapters: [{ data: [] }] }));
    await expect(educateMeForJob(jobId, { replace: true })).resolves.toEqual({ ok: false, error: "quota used up" });
    expect(takeAiQuota).toHaveBeenCalledOnce();
  });

  it("needs no confirmation for an empty v2 path or no path at all", async () => {
    useUser(client({ job_profiles: [{ data: job }], paths: [{ data: { id: "path-1" } }], path_chapters: [{ data: [] }], path_steps: [{ count: 0 }] }));
    await expect(educateMeForJob(jobId)).resolves.toEqual({ ok: false, error: "quota used up" });

    useUser(client({ job_profiles: [{ data: job }], paths: [{ data: null }], path_chapters: [{ data: [] }] }));
    await expect(educateMeForJob(jobId)).resolves.toEqual({ ok: false, error: "quota used up" });
    expect(takeAiQuota).toHaveBeenCalledTimes(2);
  });
});
