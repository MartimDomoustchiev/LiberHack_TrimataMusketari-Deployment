import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BookOpen, ChevronRight, Route } from "lucide-react";
import { ContinueLink, LessonProgress } from "@/components/learn/path/path-progress";
import { Card, EmptyState, PageHeader, btnGhost } from "@/components/ui";
import { isV3Enabled } from "@/lib/contracts/flags";
import { getT } from "@/lib/i18n/server";
import { requireOnboarded } from "@/lib/session";
import { loadPathView } from "../path/path-data";

export default async function LearnPage() {
  if (!isV3Enabled()) notFound();
  const { supabase, user, profile } = await requireOnboarded();
  if (profile.role === "employer") redirect("/dashboard");

  const { t } = await getT();
  const copy = t.learn.path;
  const { data: path } = await supabase.from("paths").select("id, dream").eq("user_id", user.id).maybeSingle();
  const view = path ? await loadPathView(supabase, user.id, path.id) : null;
  const next = view?.nextLesson;

  return (
    <div className="space-y-6">
      <PageHeader icon={BookOpen} title={copy.hub.title} subtitle={view ? path?.dream : undefined} />
      {view ? (
        <>
          <section aria-labelledby="next-lesson-heading">
            <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-2">
                <h2 id="next-lesson-heading" className="text-lg font-bold">{copy.hub.nextLesson}</h2>
                {next ? (
                  <>
                    <p className="text-xl font-bold wrap-break-word text-heading">{next.title}</p>
                    <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
                      <span className="min-w-0 wrap-break-word">{next.chapterTitle}</span>
                      <ChevronRight size={14} className="shrink-0" aria-hidden="true" />
                      <span className="min-w-0 wrap-break-word">{next.stepTitle}</span>
                    </p>
                  </>
                ) : <p className="text-sm text-muted">{copy.hub.noNextLesson}</p>}
              </div>
              {next && <ContinueLink lessonId={next.id} label={copy.continue} />}
            </Card>
          </section>

          <section aria-labelledby="chapter-progress-heading">
            <Card className="space-y-4">
              <h2 id="chapter-progress-heading" className="text-lg font-bold">{copy.hub.chapterProgress}</h2>
              <ul role="list" className="divide-y divide-border">
                {view.chapters.map(({ id, title, progress, skipped }) => (
                  <li key={id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                    <h3 className="text-base font-bold wrap-break-word">{title}</h3>
                    <LessonProgress {...progress} label={copy.lessonProgress(progress.done, progress.total)} />
                    {skipped && <p className="text-sm text-muted">{copy.skipped}</p>}
                  </li>
                ))}
              </ul>
            </Card>
          </section>

          <Link href="/path" className={`${btnGhost} min-h-11`}>
            <Route size={16} aria-hidden="true" /> {copy.hub.viewPath}
          </Link>
        </>
      ) : (
        <EmptyState icon={Route} title={copy.hub.emptyTitle} body={copy.hub.emptyBody}
          href="/path#create-learning-path" cta={copy.create.title} />
      )}
    </div>
  );
}
