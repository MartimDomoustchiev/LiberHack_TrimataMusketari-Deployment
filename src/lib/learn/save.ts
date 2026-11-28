import type { SkeletonRows } from "./generate";

/**
 * Writes a generated path in one transaction through the save_v3_path() database function
 * (migration 20261129000050_v3_path_save). The caller must already have checked who the user is:
 * the function runs with the service role and trusts p_user.
 */

/** The part of a Supabase client this module uses (the admin client in the app, a fake in tests). */
export type RpcClient = {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ error: { code?: string; message?: string } | null }>;
};

export type SaveResult = { ok: true } | { ok: false; reason: "not_ready" | "failed" };

/** The function or the v3 tables don't exist yet (the app deploys before Martin runs the migration). */
export function isNotReady(code: string | undefined): boolean {
  return code === "PGRST202" || code === "42883" || code === "PGRST205" || code === "42P01";
}

export async function savePathRows(
  client: RpcClient,
  args: { userId: string; pathId: string; dream: string; targetJobId: string | null; rows: SkeletonRows },
): Promise<SaveResult> {
  const { error } = await client.rpc("save_v3_path", {
    p_user: args.userId,
    p_path_id: args.pathId,
    p_dream: args.dream,
    p_target_job: args.targetJobId,
    p_chapters: args.rows.chapters,
    p_steps: args.rows.steps,
    p_lessons: args.rows.lessons,
  });
  if (!error) return { ok: true };
  if (isNotReady(error.code)) return { ok: false, reason: "not_ready" };
  console.error("[learn] save_v3_path failed:", error.code, (error.message ?? "").slice(0, 160));
  return { ok: false, reason: "failed" };
}
