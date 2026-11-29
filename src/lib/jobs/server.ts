import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { apifyConfigured, getItems, getRun, startRun } from "@/lib/apify/client";
import { findCurrentJobs } from "@/lib/jobs/research";
import { checkActiveJobs } from "@/lib/jobs/haiku-active";
import { takeAiQuota } from "@/lib/ai/usage";
import { moderationError } from "@/lib/moderation";
import { loadSkillLevels } from "@/lib/compat/levels";
import { loadJobProfile, saveJobProfile } from "@/lib/compat/job-profiles";
import { extractRequirements } from "@/lib/compat/requirements";
import type { Dict } from "@/lib/i18n/server";
import { maxRunsPerDay } from "@/lib/jobs/limits";
import { activeSources, isSourceEnabled, JOB_SOURCES, sourceById, sourceForUrl } from "@/lib/jobs/registry";
import { searchOwnListings } from "@/lib/jobs/own-listings";
import { supabaseJobsStore } from "@/lib/jobs/store-supabase";
import type { ApiDeps } from "@/lib/jobs/api";
import type { ApifyApi, PageDeps, RunDeps } from "@/lib/jobs/types";
import { siteUrl } from "@/lib/site-url";

/**
 * The ONE place where the pure job-search logic is wired to the real world: the registry, the Apify client, the
 * service-role store and the compat placeholders. Route handlers, pages and actions call these and nothing else.
 */

const realApify: ApifyApi = {
  configured: () => apifyConfigured(),
  startRun: (actor, input, opts) => startRun(actor, input, opts),
  getRun: (runId) => getRun(runId),
  getItems: (datasetId, opts) => getItems(datasetId, opts),
};

/**
 * Where posts from other job sites come from. With an Apify token, the site scrapers (real individual posts; the shared
 * daily cap and 6-hour cache in migration 70). Without one, Claude Haiku web search. Checked 2026-11-29: web search
 * reaches only the boards' search pages, never single posts, so on its own it found nothing for "Web dev".
 */
export function runDeps(supabase: SupabaseClient, userId: string, t: Dict): RunDeps {
  const base = {
    store: supabaseJobsStore(), now: () => new Date(), maxRunsPerDay: maxRunsPerDay(), sourceById, sourceForUrl,
    checkActive: process.env.ANTHROPIC_API_KEY?.trim() ? checkActiveJobs : undefined,
  };
  if (apifyConfigured()) {
    return { ...base, apify: realApify, sources: () => activeSources(), isSourceEnabled: (source) => isSourceEnabled(source) };
  }
  const unavailable = async (): Promise<never> => { throw new Error("scrapers-disabled"); };
  return {
    ...base,
    apify: { configured: () => false, startRun: unavailable, getRun: unavailable, getItems: unavailable },
    research: {
      configured: () => Boolean(process.env.ANTHROPIC_API_KEY),
      takeQuota: async () => (await takeAiQuota(supabase, userId, "job_research", t)).ok,
      find: query => findCurrentJobs(query),
    },
    sources: () => [...JOB_SOURCES],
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
