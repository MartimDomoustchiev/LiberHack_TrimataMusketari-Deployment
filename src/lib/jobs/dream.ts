import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadSkillLevels } from "@/lib/compat/levels";
import { isActiveJob } from "@/lib/jobs/activity";
import { toExternalCard, type JobCardData } from "@/lib/jobs/cards";
import { isUsableKeyword, normalizeKeyword } from "@/lib/jobs/keyword";
import { DAY_MS, JOB_RETENTION_DAYS } from "@/lib/jobs/limits";
import { JOB_SOURCES, sourceById } from "@/lib/jobs/registry";
import { supabaseJobsStore } from "@/lib/jobs/store-supabase";
import { safeHttpsUrl } from "@/lib/jobs/urls";

export type DreamJobs = { dream: string | null; cards: JobCardData[] };

/**
 * Ads from other job sites for the learner's dream job, WITHOUT starting a new search: the newest finished search for
 * that job on each site, by anyone, in the last 30 days (older ads are deleted anyway). The free Apify plan allows
 * only a few searches a day for everyone together, so showing what is already stored is the default; a fresh search
 * happens on /jobs. These cards link straight to the original site (short cards, as execution.md §4 asks): the job page
 * with the fit details stays for ads from the learner's own searches. Signed-in learners only.
 */
export async function dreamJobs(supabase: SupabaseClient, userId: string, limit = 30): Promise<DreamJobs> {
  try {
    const { data: path } = await supabase.from("paths").select("dream").eq("user_id", userId).eq("is_active", true).maybeSingle();
    const dream = typeof path?.dream === "string" && path.dream.trim() ? path.dream.trim() : null;
    const keyword = normalizeKeyword(dream ?? "");
    if (!dream || !isUsableKeyword(keyword)) return { dream, cards: [] };

    const store = supabaseJobsStore();
    const now = new Date();
    const since = new Date(now.getTime() - JOB_RETENTION_DAYS * DAY_MS).toISOString();
    const runs = await Promise.all(JOB_SOURCES.map((source) => store.findDoneRun(source.id, keyword, since).catch(() => null)));
    const ids = [...new Set(runs.flatMap((run) => run?.resultIds ?? []))].slice(0, 100);
    if (ids.length === 0) return { dream, cards: [] };

    const [jobs, levels] = await Promise.all([store.getJobsByIds(ids), loadSkillLevels(supabase, userId)]);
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
