"use server";

import { v3Disabled } from "@/lib/career/guard";
import { getCareerT } from "@/lib/career/t";
import { handleRunGet, handleSearchPost } from "@/lib/jobs/api";
import type { JobCardData } from "@/lib/jobs/cards";
import { jobsBoardFeed } from "@/lib/jobs/dream";
import { apiDeps } from "@/lib/jobs/server";
import { requireUser } from "@/lib/session";

/**
 * Posts from other job sites for the phone app (through /api/mobile): the same code as the website's Работа page and
 * /api/jobs/search, with the same caps and initial feed for signed-in learners. Live run results remain user-scoped.
 */

/** Dream matches followed by recent active posts, with no new search. */
export async function jobsFeed(): Promise<{ dream: string | null; cards: JobCardData[]; hasDreamMatches: boolean }> {
  if (v3Disabled()) return { dream: null, cards: [], hasDreamMatches: false };
  const { supabase, user, profile } = await requireUser();
  if (profile.role === "employer") return { dream: null, cards: [], hasDreamMatches: false };
  return jobsBoardFeed(supabase, user.id);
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
