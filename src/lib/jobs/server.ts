import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { findCurrentJobs } from "@/lib/jobs/research";
import { takeAiQuota } from "@/lib/ai/usage";
import { moderationError } from "@/lib/moderation";
import { loadSkillLevels } from "@/lib/compat/levels";
import { loadJobProfile, saveJobProfile } from "@/lib/compat/job-profiles";
import { extractRequirements } from "@/lib/compat/requirements";
import type { Dict } from "@/lib/i18n/server";
import { maxRunsPerDay } from "@/lib/jobs/limits";
import { JOB_SOURCES, sourceById, sourceForUrl } from "@/lib/jobs/registry";
import { searchOwnListings } from "@/lib/jobs/own-listings";
import { supabaseJobsStore } from "@/lib/jobs/store-supabase";
import type { ApiDeps } from "@/lib/jobs/api";
import type { PageDeps, RunDeps } from "@/lib/jobs/types";
import { siteUrl } from "@/lib/site-url";

/**
 * The ONE place where the pure job-search logic is wired to the real world: the registry, the Apify client, the
 * service-role store and the compat placeholders. Route handlers, pages and actions call these and nothing else.
 */

export function runDeps(supabase: SupabaseClient, userId: string, t: Dict): RunDeps {
  const unavailable = async (): Promise<never> => { throw new Error("scrapers-disabled"); };
  return {
    store: supabaseJobsStore(),
    apify: { configured: () => false, startRun: unavailable, getRun: unavailable, getItems: unavailable },
    research: {
      configured: () => Boolean(process.env.ANTHROPIC_API_KEY),
      takeQuota: async () => (await takeAiQuota(supabase, userId, "job_research", t)).ok,
      find: query => findCurrentJobs(query),
    },
    now: () => new Date(),
    maxRunsPerDay: maxRunsPerDay(),
    sources: () => [...JOB_SOURCES],
    sourceById,
    sourceForUrl,
    isSourceEnabled: () => true,
  };
}

export function pageDeps(supabase: SupabaseClient, userId: string, t: Dict, lang: "bg" | "en"): PageDeps {
  return {
    store: supabaseJobsStore(),
    sourceById: (id) => sourceById(id),
    now: () => new Date(),
    lang,
    loadLevels: () => loadSkillLevels(supabase, userId),
    loadJobProfile: (id) => loadJobProfile(id),
    saveJobProfile: (profile) => saveJobProfile(profile),
    extractRequirements: (input) => extractRequirements(input),
    moderate: (texts) => moderationError(t, texts),
    takeQuota: (route) => takeAiQuota(supabase, userId, route, t),
  };
}

/** The site's own origin, or "" when SITE_URL is malformed (then no POST is allowed at all, which is the safe side). */
function siteOrigin(): string {
  try {
    return new URL(siteUrl()).origin;
  } catch {
    return "";
  }
}

export function apiDeps(supabase: SupabaseClient, userId: string, ownSiteName: string, t: Dict): ApiDeps {
  return {
    run: runDeps(supabase, userId, t),
    siteOrigin: siteOrigin(),
    loadLevels: () => loadSkillLevels(supabase, userId),
    ownListings: (keyword) => searchOwnListings(supabase, keyword),
    ownSiteName,
  };
}
