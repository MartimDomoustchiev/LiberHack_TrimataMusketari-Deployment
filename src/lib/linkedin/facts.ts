import type { SupabaseClient } from "@supabase/supabase-js";
import { emptyProfileFacts, type ProfileFacts } from "@/lib/compat/contracts-shim";
import { isNotReady } from "@/lib/career/db";
import { cooldownHoursLeft } from "@/lib/linkedin/limits";
import { factsCounts, hasUsefulFacts, parseStoredFacts, substanceCount, type FactsCounts } from "@/lib/linkedin/parse";
import type { LastImport } from "@/lib/linkedin/import-flow";

/**
 * Reads of `linkedin_imports` for one user. Pass the signed-in user's own Supabase client: row level security then lets
 * them read only their own row, and every query here also filters on `user_id`, so another user's row can never be
 * returned even by a client that bypasses RLS. Not "server-only": it holds no secret (the client is passed in), which
 * keeps it testable; the table's raw column is never selected here.
 */

type Row = { facts?: unknown; fetched_at?: string | null };

/** The newest row of one user, or why there is none. `limit(1)` is last in the chain. */
async function newestRow(supabase: SupabaseClient, userId: string, columns: string): Promise<{ state: "ok"; row: Row | null } | { state: "not-ready" } | { state: "error" }> {
  try {
    const { data, error } = await supabase
      .from("linkedin_imports")
      .select(columns)
      .eq("user_id", userId)
      .order("fetched_at", { ascending: false })
      .limit(1);
    if (error) {
      if (isNotReady(error)) return { state: "not-ready" };
      console.error("linkedin_imports read failed:", error.code ?? ""); // only the code: never data
      return { state: "error" };
    }
    const row = Array.isArray(data) ? ((data[0] as Row | undefined) ?? null) : null;
    return { state: "ok", row };
  } catch (err) {
    console.error("linkedin_imports read failed:", err instanceof Error ? err.name : "unknown");
    return { state: "error" };
  }
}

/**
 * What we know about the user from their LinkedIn import (or PDF): experience, education, languages, certifications,
 * projects. Martin's CV reads it. Empty when there is no import, when the table is missing, or when the stored data
 * does not validate; never throws (a read that fails for another reason is logged with its error code only).
 *
 * SIGNATURE: `(supabase, userId)`, as the foundation's placeholder defines it and as src/app/career/page.tsx already
 * calls it. PARALLEL_PLAN.md section 2 writes `getProfileFacts(userId)`; Martin's CV must pass a Supabase client (the
 * signed-in user's own: RLS then also limits the read to their row) as the first argument.
 */
export async function getProfileFacts(supabase: SupabaseClient, userId: string): Promise<ProfileFacts> {
  const result = await newestRow(supabase, userId, "facts");
  if (result.state !== "ok" || !result.row) return emptyProfileFacts();
  return parseStoredFacts(result.row.facts) ?? emptyProfileFacts();
}

/**
 * When the user last imported (the daily limit) and how much that import held (so a much thinner re-import cannot
 * silently replace it). Reads the facts column, never `raw`; unreadable stored facts count as 0 entries.
 */
export async function readLastImport(supabase: SupabaseClient, userId: string): Promise<LastImport> {
  const result = await newestRow(supabase, userId, "facts, fetched_at");
  if (result.state !== "ok") return result;
  const at = result.row?.fetched_at;
  const facts = result.row ? parseStoredFacts(result.row.facts) : null;
  return { state: "ok", fetchedAt: typeof at === "string" ? at : null, entries: facts ? substanceCount(facts) : 0 };
}

export type ImportSummary =
  | { state: "none" }
  | { state: "not-ready" }
  | { state: "ok"; fetchedAt: string | null; counts: FactsCounts; /** hours until a new import is allowed; 0 = allowed now */ reimportInHours: number };

/** For the card: has the user imported, what did it contain, and may they import again. Never throws. */
export async function loadImportSummary(supabase: SupabaseClient, userId: string, now: Date = new Date()): Promise<ImportSummary> {
  const result = await newestRow(supabase, userId, "facts, fetched_at");
  if (result.state === "not-ready") return { state: "not-ready" };
  if (result.state === "error" || !result.row) return { state: "none" };
  const facts = parseStoredFacts(result.row.facts);
  if (!facts || !hasUsefulFacts(facts)) return { state: "none" };
  const fetchedAt = typeof result.row.fetched_at === "string" ? result.row.fetched_at : null;
  return { state: "ok", fetchedAt, counts: factsCounts(facts), reimportInHours: cooldownHoursLeft(fetchedAt, now) };
}
