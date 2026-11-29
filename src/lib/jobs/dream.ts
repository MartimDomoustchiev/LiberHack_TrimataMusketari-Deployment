import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadSkillLevels } from "@/lib/compat/levels";
import { isActiveJob } from "@/lib/jobs/activity";
import { composeStoredJobCards } from "@/lib/jobs/board-feed";
import { toExternalCard, type JobCardData } from "@/lib/jobs/cards";
import { isUsableKeyword, normalizeKeyword } from "@/lib/jobs/keyword";
import { DAY_MS, JOB_RETENTION_DAYS } from "@/lib/jobs/limits";
import { JOB_SOURCES, sourceById } from "@/lib/jobs/registry";
import { recentJobsForBoard, supabaseJobsStore } from "@/lib/jobs/store-supabase";
import type { ExternalJobRow } from "@/lib/jobs/types";
import { safeHttpsUrl } from "@/lib/jobs/urls";

export type DreamJobs = { dream: string | null; cards: JobCardData[] };

async function loadDream(supabase: SupabaseClient, userId: string): Promise<string | null> {
  const { data: path } = await supabase.from("paths").select("dream").eq("user_id", userId).eq("is_active", true).maybeSingle();
  return typeof path?.dream === "string" ? path.dream.trim() || null : null;
}

async function loadDreamJobs(dream: string | null, since: string): Promise<ExternalJobRow[]> {
  const keyword = normalizeKeyword(dream ?? "");
  if (!isUsableKeyword(keyword)) return [];
  const store = supabaseJobsStore();
  const runs = await Promise.all(JOB_SOURCES.map(source => store.findDoneRun(source.id, keyword, since).catch(() => null)));
  const ids = [...new Set(runs.flatMap(run => run?.resultIds ?? []))].slice(0, 100);
  return store.getJobsByIds(ids);
}

/**
 * Ads from other job sites for the learner's dream job, WITHOUT starting a new search: the newest finished search for
 * that job on each site, by anyone, in the last 30 days (older ads are deleted anyway). The free Apify plan allows
 * only a few searches a day for everyone together, so showing what is already stored is the default; a fresh search
 * happens on /jobs. These cards link straight to the original site (short cards, as execution.md §4 asks): the job page
 * with the fit details stays for ads from the learner's own searches. Signed-in learners only.
 */
export async function dreamJobs(supabase: SupabaseClient, userId: string, limit = 30): Promise<DreamJobs> {
  try {
    const dream = await loadDream(supabase, userId);
    const now = new Date();
    const since = new Date(now.getTime() - JOB_RETENTION_DAYS * DAY_MS).toISOString();
    const jobs = await loadDreamJobs(dream, since);
    if (!jobs.length) return { dream, cards: [] };
    const levels = await loadSkillLevels(supabase, userId);
    const cards = jobs
      .filter(job => isActiveJob(job, now))
      .map((job) => {
        const original = safeHttpsUrl(job.url);
        if (!original) return null;
        return { ...toExternalCard(job, levels, sourceById(job.source)?.name ?? job.source), href: original };
      })
      .filter((card): card is JobCardData => card !== null)
      .sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1) || (b.postedAt ?? "").localeCompare(a.postedAt ?? ""));
    return { dream, cards: cards.slice(0, limit) };
  } catch {
    return { dream: null, cards: [] };
  }
}

/** Initial board feed for the website and mobile bridge. Reading it never starts a search. */
export async function jobsBoardFeed(supabase: SupabaseClient, userId: string) {
  const now = new Date();
  const since = new Date(now.getTime() - JOB_RETENTION_DAYS * DAY_MS).toISOString();
  const limit = 30;
  const pageSize = 100;
  const [dream, levels] = await Promise.all([loadDream(supabase, userId).catch(() => null), loadSkillLevels(supabase, userId)]);
  const matched = await loadDreamJobs(dream, since).catch(() => []);
  const recent: ExternalJobRow[] = [];
  const compose = () => composeStoredJobCards({ dreamJobs: matched, recentJobs: recent, levels, now, limit,
    siteName: source => sourceById(source)?.name ?? source });
  let feed = compose();
  for (let offset = 0; feed.cards.length < limit; offset += pageSize) {
    const page = await recentJobsForBoard(since, offset, pageSize).catch(() => null);
    if (!page) break;
    recent.push(...page.jobs);
    feed = compose();
    if (!page.more) break;
  }
  return { dream, ...feed };
}
