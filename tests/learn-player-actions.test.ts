import { beforeEach, describe, expect, it, vi } from "vitest";
import { finishExercise, markLessonRead } from "@/app/actions/learn-exercise";
import { recordSkillEvidence } from "@/lib/contracts/evidence";
import { isV3Enabled } from "@/lib/contracts/flags";
import { DICTS } from "@/lib/i18n/dictionaries";
import { getT } from "@/lib/i18n/server";
import { requireUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/contracts/evidence", () => ({ recordSkillEvidence: vi.fn() }));
vi.mock("@/lib/contracts/flags", () => ({ isV3Enabled: vi.fn() }));
vi.mock("@/lib/i18n/server", () => ({ getT: vi.fn() }));
vi.mock("@/lib/session", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

const lessonId = "00000000-0000-4000-8000-000000000002";
const userId = "00000000-0000-4000-8000-000000000003";
const lesson = {
  step_id: "step-id",
  concepts: [{ tag: "flexbox", label: "Flexbox", skill: "CSS" }],
  lesson_content: {
    sections: [{ id: "s1", heading: "Flexbox", body: "Flexbox is a layout model.", speakable: "Flexbox is a layout model." }],
    sources: [],
    concepts: [{ tag: "flexbox", label: "Flexbox", skill: "CSS" }],
    exercise: [{ id: "q1", kind: "fill", concept: "flexbox", prompt: "Use display: ___.", options: ["flex", "grid"], answer: 0, explain: "Flex sets up a flex container." }],
  },
};

type Reply = { data?: unknown; error?: { code: string } | null };

function query({ data = null, error = null }: Reply = {}) {
  const reply = Promise.resolve({ data, error });
  const builder = {
    select: vi.fn(() => builder), eq: vi.fn(() => builder), limit: vi.fn(() => builder), gt: vi.fn(() => builder),
    gte: vi.fn(() => builder), lte: vi.fn(() => builder), order: vi.fn(() => builder), insert: vi.fn(() => builder),
    upsert: vi.fn(() => builder), update: vi.fn(() => builder),
    maybeSingle: () => reply, single: () => reply, then: reply.then.bind(reply),
  };
  return builder;
}

// The rpc defaults to "function missing" (before migration 052), so finishExercise uses its step-by-step save.
function client(replies: Record<string, Reply[]>, rpcReply: Reply = { error: { code: "PGRST202" } }) {
  const tables = new Map(Object.entries(replies).map(([table, rows]) => [table, rows.map(query)]));
  const from = vi.fn((table: string) => {
    const queries = tables.get(table);
    if (!queries?.length) throw new Error(`Unexpected query to ${table}`);
    return queries.shift()!;
  });
  const rpc = vi.fn(async () => ({ data: rpcReply.data ?? null, error: rpcReply.error ?? null }));
  return { from, rpc };
}

function useClient(supabase: ReturnType<typeof client>, role = "youth") {
  vi.mocked(requireUser).mockResolvedValue({ supabase, user: { id: userId }, profile: { role } } as unknown as Awaited<ReturnType<typeof requireUser>>);
}

function useAdmin(admin: ReturnType<typeof client>) {
  vi.mocked(createAdminClient).mockReturnValue(admin as unknown as ReturnType<typeof createAdminClient>);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getT).mockResolvedValue({ lang: "en", t: DICTS.en });
  vi.mocked(isV3Enabled).mockReturnValue(true);
  vi.mocked(recordSkillEvidence).mockResolvedValue(undefined);
});

describe("finishExercise", () => {
  it.each(["PGRST205", "42P01", "PGRST202", "42883"])("returns not-ready for %s without service-role writes", async (code) => {
    useClient(client({ path_lessons: [{ error: { code } }] }));
    await expect(finishExercise(lessonId, "[0]")).resolves.toEqual({ ok: false, error: DICTS.en.learn.player.openError.not_ready });
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it("refuses an employer and a lesson outside the caller's ownership", async () => {
    const employer = client({});
    useClient(employer, "employer");
    await expect(finishExercise(lessonId, "[0]")).resolves.toEqual({ ok: false, error: DICTS.en.learn.player.employer });
    expect(employer.from).not.toHaveBeenCalled();

    const learner = client({ path_lessons: [{ data: null }] });
    useClient(learner);
    await expect(finishExercise(lessonId, "[0]")).resolves.toEqual({ ok: false, error: DICTS.en.learn.player.openError.not_found });
    expect(learner.from.mock.results[0].value.eq.mock.calls).toEqual([["id", lessonId], ["user_id", userId]]);
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it.each([true, false])("advances the step only if every lesson has an attempt (%s)", async (allAttempted) => {
    const supabase = client({
      path_lessons: [{ data: lesson }, { data: [
        { id: lessonId, lesson_attempts: [{ id: "new-attempt" }] },
        { id: "sibling", lesson_attempts: allAttempted ? [{ id: "sibling-attempt" }] : [] },
      ] }],
      path_steps: [{ data: { path_id: "path-id" } }], lesson_attempts: [{ data: [{ id: "earlier" }] }, { data: [] }],
      lesson_progress: [{}], skill_evidence: [{}],
    });
    const admin = client({ lesson_attempts: [{ data: { id: "new-attempt" } }], lesson_progress: [{}], path_steps: [{}] });
    useClient(supabase);
    useAdmin(admin);

    const results = [{ questionId: "q1", chosen: 0, correct: true, concept: "flexbox" }];
    await expect(finishExercise(lessonId, "[0]")).resolves.toEqual({ ok: true, attemptId: "new-attempt", correct: 1, total: 1, xp: 7, results });
    const [attempt, progress, step] = admin.from.mock.results.map(({ value }) => value);
    expect(attempt.insert).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ user_id: userId, lesson_id: lessonId, correct: 1, xp: 7, results }));
    expect(progress.upsert).toHaveBeenCalledExactlyOnceWith(
      { user_id: userId, lesson_id: lessonId, status: "done", updated_at: expect.any(String) },
      { onConflict: "user_id,lesson_id" },
    );
    expect(recordSkillEvidence).toHaveBeenCalledExactlyOnceWith(userId, [{ skill: "css", source: "exercise", level: 60, refId: "new-attempt" }]);
    if (allAttempted) {
      expect(step.update).toHaveBeenCalledExactlyOnceWith({ done: true });
      expect(step.eq.mock.calls).toEqual([["id", "step-id"], ["path_id", "path-id"]]);
    } else {
      expect(admin.from).not.toHaveBeenCalledWith("path_steps");
    }
  });
});

describe("finishExercise with finish_v3_exercise (migration 052)", () => {
  const results = [{ questionId: "q1", chosen: 0, correct: true, concept: "flexbox" }];

  it("saves everything in one database call and returns the database's XP", async () => {
    useClient(client({ path_lessons: [{ data: lesson }] }));
    const admin = client({}, { data: [{ attempt_id: "atomic-attempt", xp: 7 }] });
    useAdmin(admin);

    await expect(finishExercise(lessonId, "[0]")).resolves.toEqual({ ok: true, attemptId: "atomic-attempt", correct: 1, total: 1, xp: 7, results });
    expect(admin.rpc).toHaveBeenCalledExactlyOnceWith("finish_v3_exercise", {
      p_user: userId, p_lesson: lessonId, p_results: results, p_correct: 1, p_total: 1,
      p_xp_first: 15, p_xp_replay: 7, p_daily_cap: 300,
      p_evidence: [{ skill: "css", level: 60, source: "exercise" }],
    });
    expect(admin.from).not.toHaveBeenCalled();
    expect(recordSkillEvidence).not.toHaveBeenCalled();
  });

  it("fails without step-by-step writes when the database call fails for another reason", async () => {
    useClient(client({ path_lessons: [{ data: lesson }] }));
    const admin = client({}, { error: { code: "23514" } });
    useAdmin(admin);

    await expect(finishExercise(lessonId, "[0]")).resolves.toEqual({ ok: false, error: DICTS.en.learn.player.saveFailed });
    expect(admin.from).not.toHaveBeenCalled();
    expect(recordSkillEvidence).not.toHaveBeenCalled();
  });
});

describe("markLessonRead", () => {
  it("clamps activity and records first-read evidence for a new row", async () => {
    useClient(client({ path_lessons: [{ data: lesson }], lesson_progress: [{}], skill_evidence: [{ data: [] }] }));
    const admin = client({ lesson_progress: [{ data: { lesson_id: lessonId } }] });
    useAdmin(admin);

    await expect(markLessonRead(lessonId, 8000, -3)).resolves.toEqual({ ok: true });
    expect(admin.from.mock.results[0].value.upsert).toHaveBeenCalledExactlyOnceWith(
      { user_id: userId, lesson_id: lessonId, status: "read", time_spent_s: 7200, replays: 0, updated_at: expect.any(String) },
      { onConflict: "user_id,lesson_id", ignoreDuplicates: true },
    );
    expect(recordSkillEvidence).toHaveBeenCalledExactlyOnceWith(userId, [{ skill: "css", source: "lesson", level: 35, refId: lessonId }]);
  });

  it("retries a lost update using the latest counters and preserves done status", async () => {
    useClient(client({ path_lessons: [{ data: lesson }], lesson_progress: [
      { data: { status: "read", time_spent_s: 7, replays: 1, updated_at: "first" } },
      { data: { status: "done", time_spent_s: 10, replays: 3, updated_at: "second" } },
    ] }));
    const admin = client({ lesson_progress: [{}, { data: { lesson_id: lessonId } }] });
    useAdmin(admin);

    await expect(markLessonRead(lessonId, 18.5, 250)).resolves.toEqual({ ok: true });
    const write = admin.from.mock.results[1].value;
    expect(write.update).toHaveBeenCalledExactlyOnceWith({ status: "done", time_spent_s: 28, replays: 203, updated_at: expect.any(String) });
    expect(write.eq).toHaveBeenCalledWith("updated_at", "second");
    expect(recordSkillEvidence).not.toHaveBeenCalled();
  });

  it("records reading evidence once when an exercise finished before the first read", async () => {
    const completed = { status: "done", time_spent_s: 0, replays: 0, updated_at: "completion" };
    useClient(client({
      path_lessons: [{ data: lesson }, { data: lesson }],
      lesson_progress: [{ data: completed }, { data: completed }],
      skill_evidence: [{ data: [] }, { data: [{ skill: "css" }] }],
    }));
    const admin = client({ lesson_progress: [{ data: { lesson_id: lessonId } }, { data: { lesson_id: lessonId } }] });
    useAdmin(admin);

    await expect(markLessonRead(lessonId, 0, 0)).resolves.toEqual({ ok: true });
    await expect(markLessonRead(lessonId, 3, 1)).resolves.toEqual({ ok: true });
    expect(admin.from.mock.results[1].value.update).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ status: "done", time_spent_s: 3, replays: 1 }));
    expect(recordSkillEvidence).toHaveBeenCalledTimes(1);
  });
});
