import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, BookOpen } from "lucide-react";
import { openLesson } from "@/app/actions/learn-lesson";
import { LessonPlayer } from "@/components/learn/player/lesson-player";
import { btnGhost, Card, PageHeader } from "@/components/ui";
import { isV3Enabled } from "@/lib/contracts/flags";
import { getT } from "@/lib/i18n/server";
import { requireOnboarded } from "@/lib/session";

export const maxDuration = 120;

export default async function LessonPage({ params }: { params: Promise<{ lessonId: string }> }) {
  if (!isV3Enabled()) notFound();
  const { profile } = await requireOnboarded();
  if (profile.role === "employer") redirect("/dashboard");

  const { lessonId } = await params;
  const { lang, t } = await getT();
  const result = await openLesson(lessonId);
  if (result.ok) return <LessonPlayer key={result.lesson.id} lesson={result.lesson} lang={lang} />;

  const copy = t.learn.player;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader icon={BookOpen} title={copy.unavailable} />
      <Card className="space-y-4">
        <p className="text-muted">{copy.openError[result.reason]}</p>
        <Link href="/path" className={`${btnGhost} min-h-11`}>
          <ArrowLeft size={16} aria-hidden="true" /> {copy.backToPath}
        </Link>
      </Card>
    </div>
  );
}
