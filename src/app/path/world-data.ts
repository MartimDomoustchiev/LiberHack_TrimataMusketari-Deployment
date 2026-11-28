import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { WorldChapter } from "@/components/learn/game/world";
import type { Dict } from "@/lib/i18n/dictionaries";
import { bestStars, playerStats } from "@/lib/learn/game";
import type { loadPathView } from "./path-data";

type PathView = NonNullable<Awaited<ReturnType<typeof loadPathView>>>;

/** The learner's v3 path as the game's world: one region per chapter, stars per level, a boss per chapter. */
export async function loadWorld(supabase: SupabaseClient, userId: string, view: PathView, t: Dict) {
  const [{ data: attempts }, { data: passed }] = await Promise.all([
    supabase.from("lesson_attempts").select("lesson_id, correct, total, xp, created_at").eq("user_id", userId).limit(5000),
    supabase.from("chapter_interviews").select("chapter_id").eq("user_id", userId).eq("passed", true).limit(500),
  ]);
  const stars = bestStars(attempts ?? []);
  const passedIds = new Set((passed ?? []).map((row) => row.chapter_id as string));

  const chapters: WorldChapter[] = view.chapters.map((chapter) => {
    const allDone = chapter.progress.total > 0 && chapter.progress.done >= chapter.progress.total;
    return {
      id: chapter.id,
      title: chapter.title,
      levelTag: t.learn.path.levels[chapter.level],
      skipped: chapter.skipped,
      progress: chapter.progress,
      steps: chapter.steps.map((step) => ({
        id: step.id,
        title: step.title,
        lessons: step.lessons.map((lesson) => ({ id: lesson.id, title: lesson.title, status: lesson.status, stars: stars.get(lesson.id) ?? 0 })),
      })),
      boss: passedIds.has(chapter.id) ? "done" : allDone || chapter.skipped ? "ready" : "locked",
    };
  });
  return { chapters, stats: playerStats(attempts ?? []), currentId: view.nextLesson?.id ?? null };
}

/** `?from=<lessonId>` after a finished level (plays the unlock on the map), or null. */
export function fromLesson(value: string | string[] | undefined): string | null {
  return typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value) ? value : null;
}
