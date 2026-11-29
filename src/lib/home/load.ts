import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadPathCompatibility, loadPathView } from "@/app/path/path-data";
import { loadCareerPaths } from "@/lib/career/career-tab";
import { rankListings, type ListingMatch, type ListingRow } from "@/lib/career/listing-match";
import { isV3Enabled } from "@/lib/contracts/flags";
import { playerStats, sofiaDay } from "@/lib/learn/game";
import { latestReportedJob } from "@/lib/jobs/history";
import { todayInSofia } from "@/lib/dates";
import { chooseToday, lastSevenDays, pathPercent, weekDots, type TodayState } from "@/lib/home/today";

export type HomeData = {
  today: TodayState;
  /** A saved job with a report: its title and the first skill to learn for it. */
  jobNote: { title: string; skill: string } | null;
  streak: { count: number; playedToday: boolean; week: boolean[]; days: string[] };
  goal: { dream: string; percent: number; gap: string | null } | null;
  fresh: ListingMatch[];
};

/** Everything the home page shows for a learner. Each part fails on its own: a missing table never blanks the page. */
export async function loadHome(supabase: SupabaseClient, userId: string, now = new Date()): Promise<HomeData | null> {
  if (!isV3Enabled()) return null;

  const { data: path } = await supabase.from("paths").select("id, dream").eq("user_id", userId).eq("is_active", true).maybeSingle<{ id: string; dream: string }>();
  const view = path ? await loadPathView(supabase, userId, path.id).catch(() => null) : null;
  const done = view?.chapters.reduce((sum, chapter) => sum + chapter.progress.done, 0) ?? 0;
  const total = view?.chapters.reduce((sum, chapter) => sum + chapter.progress.total, 0) ?? 0;

  const { data: attempts } = await supabase.from("lesson_attempts").select("xp, created_at").eq("user_id", userId).limit(5000);
  const rows = (attempts ?? []) as { xp: number | null; created_at: string }[];
  const stats = playerStats(rows, now);
  const played = new Set(rows.map((row) => sofiaDay(row.created_at)));
  const days = lastSevenDays(now, sofiaDay);

  const compat = path && view ? await loadPathCompatibility(supabase, userId, path.id).catch(() => null) : null;
  const goal = path ? { dream: path.dream, percent: pathPercent(done, total), gap: compat?.gaps[0]?.label ?? null } : null;

  // the jobs of the app that fit best (the same ranking as the job board)
  let fresh: ListingMatch[] = [];
  try {
    const [{ levelsWithCv }, { data: listings }] = await Promise.all([
      loadCareerPaths(supabase, userId),
      supabase.from("listings").select("id, title, company, city, kind, skills").eq("status", "open")
        .or(`closes_at.is.null,closes_at.gte.${todayInSofia()}`).order("created_at", { ascending: false }).limit(300),
    ]);
    fresh = rankListings((listings ?? []) as ListingRow[], levelsWithCv, 2);
  } catch {
    fresh = [];
  }

  return {
    today: chooseToday({ hasPath: Boolean(path), nextLesson: view?.nextLesson ?? null, done, total }),
    jobNote: await latestReportedJob(supabase, userId),
    streak: { count: stats.streak, playedToday: stats.playedToday, week: weekDots(played, days), days },
    goal,
    fresh,
  };
}
