import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createOpenAlexClient, type OpenAlexCache, type OpenAlexLookupClient } from "./client";

export type { OpenAlexSource, OpenAlexTopic, OpenAlexWork } from "./parse";

const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const MISSING_TABLE_RETRY_MS = 10 * 60 * 1000;

let cacheOffUntil = 0;

function isMissingTable(code: string | undefined): boolean {
  return code === "PGRST205" || code === "42P01";
}

/**
 * OpenAlex answers shared by every user, in the openalex_cache table (service role only), kept 30 days:
 * search calls cost money against a small daily budget. Until the table exists the cache is simply off.
 */
function supabaseCache(): OpenAlexCache {
  return {
    async get(key) {
      if (Date.now() < cacheOffUntil) return null;
      const { data, error } = await createAdminClient()
        .from("openalex_cache")
        .select("payload, fetched_at")
        .eq("key", key)
        .maybeSingle();
      if (error) {
        if (isMissingTable(error.code)) cacheOffUntil = Date.now() + MISSING_TABLE_RETRY_MS;
        return null;
      }
      if (!data || Date.now() - new Date(data.fetched_at as string).getTime() > MAX_AGE_MS) return null;
      return data.payload;
    },
    async set(key, payload) {
      if (Date.now() < cacheOffUntil) return;
      const { error } = await createAdminClient()
        .from("openalex_cache")
        .upsert({ key, payload, fetched_at: new Date().toISOString() }, { onConflict: "key" });
      if (error && isMissingTable(error.code)) cacheOffUntil = Date.now() + MISSING_TABLE_RETRY_MS;
    },
  };
}

let client: OpenAlexLookupClient | null = null;

/** The app's OpenAlex client (server only). Created on first use, so env vars are read at runtime. */
export function getOpenAlex(): OpenAlexLookupClient {
  client ??= createOpenAlexClient({ apiKey: process.env.OPENALEX_API_KEY || undefined, cache: supabaseCache() });
  return client;
}
