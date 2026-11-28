import Link from "next/link";
import { ArrowRight, Check, Lock, Route, Star } from "lucide-react";
import { CertificateList } from "@/components/career/certificate-list";
import { CompatBar } from "@/components/career/compat-bar";
import { InterviewGate } from "@/components/coach/interview-gate";
import { Card, PageHeader, Tag } from "@/components/ui";
import type { Compat } from "@/lib/contracts";
import type { Lang } from "@/lib/i18n/dictionaries";
import type { learnPathEn } from "@/lib/i18n/learn-path";
import type { LearningPathView, PathChapterView, PathLessonView } from "@/lib/learn/path-view";
import { ContinueLink, LessonProgress } from "./path-progress";

type Copy = typeof learnPathEn;

export function PathChapters({ dream, view, compat, lang, copy }: {
  dream: string;
  view: LearningPathView;
  compat: Compat | null;
  lang: Lang;
  copy: Copy;
}) {
  return (
    <>
      <PageHeader icon={Route} tone="flame" title={copy.title(dream)} />
      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
        <div className="min-w-0 flex-1">
          <LessonProgress {...view.progress} label={copy.lessonProgress(view.progress.done, view.progress.total)} />
        </div>
        {view.nextLesson && <ContinueLink lessonId={view.nextLesson.id} label={copy.continue} />}
      </Card>
      {compat && <CompatBar compat={compat} lang={lang} />}
      {view.chapters.map((chapter) => <Chapter key={chapter.id} chapter={chapter} copy={copy} lang={lang} />)}
    </>
  );
}

function Chapter({ chapter, copy, lang }: { chapter: PathChapterView; copy: Copy; lang: Lang }) {
  const headingId = `chapter-${chapter.id}`;
  return (
    <section aria-labelledby={headingId}>
      <Card className="space-y-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h2 id={headingId} className="min-w-0 text-xl font-bold wrap-break-word sm:text-2xl">{chapter.title}</h2>
            <Tag tone="night">{copy.levels[chapter.level]}</Tag>
          </div>
          {chapter.goal && <p className="text-sm leading-relaxed text-muted">{chapter.goal}</p>}
        </div>
        <LessonProgress {...chapter.progress} label={copy.lessonProgress(chapter.progress.done, chapter.progress.total)} />
        {chapter.testOut && (
          <p className="rounded-xl bg-lagoon-soft px-3 py-2.5 text-sm text-lagoon-ink">
            {chapter.skipped ? copy.skipped : copy.testOut}
          </p>
        )}
        {chapter.progress.total === 0 && <p className="text-sm text-muted">{copy.noLessons}</p>}
        {chapter.steps.length > 0 && (
          <ol role="list" className="space-y-4">
            {chapter.steps.map((step) => (
              <li key={step.id} className="rounded-xl border border-border p-3 sm:p-4">
                <h3 className="flex items-baseline gap-2 text-base font-bold">
                  {step.done && (
                    <>
                      <Check size={16} className="shrink-0 self-center text-lagoon-ink" aria-hidden="true" />
                      <span className="sr-only">{copy.stepDone}</span>
                    </>
                  )}
                  <span className="min-w-0 wrap-break-word">{step.title}</span>
                </h3>
                {step.description && <p className="mt-1 text-sm leading-relaxed text-muted">{step.description}</p>}
                {step.lessons.length > 0 && (
                  <ol role="list" className="mt-3 space-y-1">
                    {step.lessons.map((lesson) => <Lesson key={lesson.id} lesson={lesson} copy={copy} />)}
                  </ol>
                )}
              </li>
            ))}
          </ol>
        )}
        <div className="space-y-4 border-t border-border pt-4">
          <CertificateList chapterId={chapter.id} lang={lang} />
          <InterviewGate chapterId={chapter.id} lang={lang} />
        </div>
      </Card>
    </section>
  );
}

const lessonRow = "flex min-h-11 items-center gap-2.5 rounded-lg px-3 py-2 text-sm";

function Lesson({ lesson, copy }: { lesson: PathLessonView; copy: Copy }) {
  if (lesson.status === "locked") {
    return (
      <li>
        <div role="group" aria-disabled="true" className={`${lessonRow} text-muted`}>
          <Lock size={16} className="shrink-0" aria-hidden="true" />
          <span className="min-w-0 wrap-break-word">{lesson.title}</span>
          <span className="sr-only">{copy.locked}</span>
        </div>
      </li>
    );
  }

  const done = lesson.status === "done";
  return (
    <li>
      <Link href={`/learn/${lesson.id}`} prefetch={false}
        className={`${lessonRow} ${done ? "bg-lagoon-soft text-lagoon-ink" : "bg-brand-soft font-semibold text-flame-ink"} hover:brightness-95`}>
        {done && <Check size={16} className="shrink-0" aria-hidden="true" />}
        <span className="min-w-0 flex-1 wrap-break-word">{lesson.title}</span>
        {done && <span className="sr-only">{copy.lessonDone}</span>}
        {!done && lesson.read && <span className="text-xs font-semibold">{copy.read}</span>}
        {lesson.perfect && (
          <>
            <Star size={17} className="shrink-0 fill-sun text-sun-ink" aria-hidden="true" />
            <span className="sr-only">{copy.perfect}</span>
          </>
        )}
        {!done && <ArrowRight size={16} className="shrink-0" aria-hidden="true" />}
      </Link>
    </li>
  );
}
