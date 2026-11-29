"use server";

import { v3Disabled } from "@/lib/career/guard";
import { getCareerT } from "@/lib/career/t";
import { handleRunGet, handleSearchPost } from "@/lib/jobs/api";
import type { JobCardData } from "@/lib/jobs/cards";
import { dreamJobs } from "@/lib/jobs/dream";
import { apiDeps } from "@/lib/jobs/server";
import { requireUser } from "@/lib/session";

/**
 * Posts from other job sites for the phone app (through /api/mobile): the same code as the website's Работа page and
 * /api/jobs/search, with the same caps (the shared Apify / Claude Haiku limits and the 6-hour cache) and the same rule that a
 * person only sees posts from searches they ran. The website keeps using the API routes.
 */

/** What is already stored for the person's dream job (no new search, nothing spent). */
export async function jobsFeed(): Promise<{ dream: string | null; cards: JobCardData[] }> {
  if (v3Disabled()) return { dream: null, cards: [] };
  const { supabase, user, profile } = await requireUser();
  if (profile.role === "employer") return { dream: null, cards: [] };
  return dreamJobs(supabase, user.id);
}

/** Start (or reuse) one search per job site: { runs, own } or { error, own }, like POST /api/jobs/search. */
export async function startJobSearch(keyword: string): Promise<unknown> {
  if (v3Disabled()) return { error: "not-ready", own: [] };
  const { supabase, user } = await requireUser();
  const { c, t } = await getCareerT();
  const deps = apiDeps(supabase, user.id, c.jobs.ownSite, t);
  // called from our own app, not a browser form: the Origin check of the API route does not apply
  const { body } = await handleSearchPost({ origin: deps.siteOrigin, rawBody: JSON.stringify({ keyword }), userId: user.id }, deps);
  return body;
}

/** Where one search stands: { run, jobs } or { error }, like GET /api/jobs/search/[id]. */
export async function jobRun(id: string): Promise<unknown> {
  if (v3Disabled()) return { error: "not-found" };
  const { supabase, user } = await requireUser();
  const { c, t } = await getCareerT();
  const { body } = await handleRunGet({ id, userId: user.id }, apiDeps(supabase, user.id, c.jobs.ownSite, t));
  return body;
}
