import { notFound, redirect } from "next/navigation";
import { EmptyWorld, World, type WorldChapter } from "@/components/learn/game/world";
import { isV3Enabled } from "@/lib/contracts/flags";
import { getT } from "@/lib/i18n/server";
import { bestStars, careerTheme, playerStats } from "@/lib/learn/game";
import { requireOnboarded } from "@/lib/session";
import { loadPathView } from "../path/path-data";

/**
 * "Уроци" is the learning game: the learner's v3 path drawn as a world of levels, one region per chapter, a boss (the
 * chapter interview) at the end of each. Coming back from a finished level (?from=<lessonId>) plays the unlock.
 */
export default async function LearnPage({ searchParams }: PageProps<"/learn">) {
  if (!isV3Enabled()) notFound();
  const { supabase, user, profile } = await requireOnboarded();
  if (profile.role === "employer") redirect("/dashboard");

  const { lang, t } = await getT();
  const { data: path } = await supabase.from("paths").select("id, dream").eq("user_id", user.id).maybeSingle();
  const dream = typeof path?.dream === "string" ? path.dream : "";
  const theme = careerTheme(dream);
  const view = path ? await loadPathView(supabase, user.id, path.id) : null;
  if (!view) return <EmptyWorld lang={lang} theme={theme} />;

  const [{ data: attempts }, { data: passed }] = await Promise.all([
    supabase.from("lesson_attempts").select("lesson_id, correct, total, xp, created_at").eq("user_id", user.id).limit(5000),
    supabase.from("chapter_interviews").select("chapter_id").eq("user_id", user.id).eq("passed", true).limit(500),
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

  const from = (await searchParams).from;
  const fromId = typeof from === "string" && /^[0-9a-f-]{36}$/i.test(from) ? from : null;
  return (
    <World
      lang={lang} chapters={chapters} stats={playerStats(attempts ?? [])} theme={theme} dream={dream}
      currentId={view.nextLesson?.id ?? null} fromId={fromId}
    />
  );
}
