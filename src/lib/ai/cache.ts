import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

const MAX_AGE_MS = 6 * 60 * 60 * 1000;

export function cacheKey(parts: unknown): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

/**
 * Saved AI answers per user (ai_cache table, migration 7), so reloading a page, going back or
 * switching language doesn't spend another AI call. Returns null when nothing fresh is saved
 * or the table doesn't exist yet.
 */
export async function readAiCache<T>(supabase: SupabaseClient, userId: string, key: string): Promise<T | null> {
  const { data, error } = await supabase
    .from("ai_cache")
    .select("payload, created_at")
    .eq("user_id", userId)
    .eq("key", key)
    .maybeSingle();
  if (error || !data) return null;
  if (Date.now() - new Date(data.created_at as string).getTime() > MAX_AGE_MS) return null;
  return data.payload as T;
}

export async function writeAiCache(supabase: SupabaseClient, userId: string, key: string, payload: unknown): Promise<void> {
  await supabase
    .from("ai_cache")
    .upsert({ user_id: userId, key, payload, created_at: new Date().toISOString() }, { onConflict: "user_id,key" });
}
