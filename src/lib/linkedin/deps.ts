import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { takeAiQuota } from "@/lib/ai/usage";
import { isNotReady, isUniqueViolation } from "@/lib/career/db";
import { replaceSkillEvidence } from "@/lib/compat/evidence";
import type { Dict } from "@/lib/i18n/server";
import { moderationError } from "@/lib/moderation";
import { syncProfileSkills } from "@/lib/skills";
import { createAdminClient } from "@/lib/supabase/admin";
import { readLastImport } from "@/lib/linkedin/facts";
import { fetchLinkedInProfile } from "@/lib/linkedin/fetch-profile";
import type { ImportDeps, ImportRecord, Outcome } from "@/lib/linkedin/import-flow";
import { readPdfFacts } from "@/lib/linkedin/pdf-read";
import type { FillField, ProfileFields, ProfileFill } from "@/lib/linkedin/profile-fill";

/** Route name for takeAiQuota (free text, 20 characters at most): the PDF reading is the only AI call of the import. */
export const PDF_QUOTA_ROUTE = "linkedin_pdf";

/**
 * Raw LinkedIn data is readable only by its owner and the server, and the table has no write policy for users: it is
 * written with the service role. `userId` always comes from the signed-in session, never from the form.
 */
async function saveImport(userId: string, record: ImportRecord): Promise<Outcome> {
  const admin = createAdminClient();
  const row = {
    user_id: userId,
    url: record.url || null,
    raw: record.raw,
    facts: record.facts,
    fetched_at: record.fetchedAt,
  };
  const { error } = await admin.from("linkedin_imports").insert(row);
  if (!error) {
    // Keep the latest import for each user.
    await admin.from("linkedin_imports").delete().eq("user_id", userId).lt("fetched_at", record.fetchedAt);
    return "ok";
  }
  if (isNotReady(error)) return "not-ready";
  if (!isUniqueViolation(error)) {
    console.error("linkedin_imports insert failed:", error.code);
    return "error";
  }
  // one row per user: replace it
  const { error: updateError } = await admin
    .from("linkedin_imports")
    .update({ url: row.url, raw: row.raw, facts: row.facts, fetched_at: row.fetched_at })
    .eq("user_id", userId);
  if (!updateError) return "ok";
  if (isNotReady(updateError)) return "not-ready";
  console.error("linkedin_imports update failed:", updateError.code);
  return "error";
}

async function readProfileFields(supabase: SupabaseClient, userId: string): Promise<ProfileFields | null> {
  const { data, error } = await supabase.from("profiles").select("headline, city, declared_skills").eq("id", userId).maybeSingle();
  if (error || !data) return null;
  return {
    headline: typeof data.headline === "string" ? data.headline : "",
    city: typeof data.city === "string" ? data.city : "",
    declared_skills: Array.isArray(data.declared_skills) ? (data.declared_skills as string[]) : [],
  };
}

/**
 * Fills only fields that are STILL empty, with the signed-in user's own client (they may update their own profile, as
 * the profile form does). Every field carries a database-side guard in the UPDATE itself, so what the user typed or
 * saved while the actor (and the moderation call) was running is never overwritten: `eq(field, "")` for the text
 * fields and `eq("declared_skills", "{}")` for the skills (PostgREST compares a text[] column with the array literal
 * `{}`; UNVERIFIED against a live database, tests only check the filter). A field is reported as written only when a
 * row really came back.
 */
async function writeProfileFields(supabase: SupabaseClient, userId: string, fill: ProfileFill): Promise<FillField[]> {
  const written: FillField[] = [];
  if (fill.headline) {
    const { data, error } = await supabase.from("profiles").update({ headline: fill.headline }).eq("id", userId).eq("headline", "").select("id");
    if (!error && data && data.length > 0) written.push("headline");
  }
  if (fill.city) {
    const { data, error } = await supabase.from("profiles").update({ city: fill.city }).eq("id", userId).eq("city", "").select("id");
    if (!error && data && data.length > 0) written.push("city");
  }
  if (fill.declared_skills && fill.declared_skills.length > 0) {
    const { data, error } = await supabase
      .from("profiles")
      .update({ declared_skills: fill.declared_skills })
      .eq("id", userId)
      .eq("declared_skills", "{}")
      .select("id");
    if (!error && data && data.length > 0) written.push("skills");
  }
  if (written.includes("skills")) await syncProfileSkills(supabase, userId); // profiles.skills = declared + achievements
  return written;
}

/** The real data layer of the import, for one signed-in user. */
export function createImportDeps(supabase: SupabaseClient, t: Dict): ImportDeps {
  return {
    now: () => new Date(),
    // Read with the service role (still filtered by the session's user id). With the user's own client, a missing SELECT
    // policy would return an empty list instead of an error, the limit would read as "never imported", and every attempt
    // would call (and pay for) Apify. The server may always read the user's own row.
    lastImport: (userId) => readLastImport(createAdminClient(), userId),
    fetchProfile: (username) => fetchLinkedInProfile(username),
    takeScrapeAttempt: async (userId) => {
      if (!process.env.ANTHROPIC_API_KEY) return { ok: false, reason: "not-configured" };
      const quota = await takeAiQuota(supabase, userId, "linkedin_url", t);
      return quota.ok ? { ok: true } : { ok: false, reason: "limit" };
    },
    readPdf: (bytes) => readPdfFacts(bytes),
    takeQuota: (userId) => takeAiQuota(supabase, userId, PDF_QUOTA_ROUTE, t),
    save: saveImport,
    readProfileFields: (userId) => readProfileFields(supabase, userId),
    isBlocked: async (texts) => (await moderationError(t, texts)) !== null,
    writeProfileFields: (userId, fill) => writeProfileFields(supabase, userId, fill),
    replaceEvidence: async (userId, items) => {
      const result = await replaceSkillEvidence(userId, "linkedin", items);
      return result.ok ? "ok" : result.notReady ? "not-ready" : "error";
    },
  };
}
