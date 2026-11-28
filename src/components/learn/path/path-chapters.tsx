import { ArrowRight, Check, ChevronRight, Lock, Route, Star } from "lucide-react";
import { CompatBar } from "@/components/career/compat-bar";
import { InterviewGateStatus } from "@/components/coach/interview-gate";
import { Card, PageHeader, Tag } from "@/components/ui";
import type { InterviewGateState } from "@/lib/coach/interview";
import type { Compat } from "@/lib/contracts";
import type { Lang } from "@/lib/i18n/dictionaries";
import type { learnPathEn } from "@/lib/i18n/learn-path";
import {
  currentPathChapterId, isPathStepFinished, pathChapterState,
  type LearningPathView, type PathChapterView, type PathLessonView,
} from "@/lib/learn/path-view";
import { ContinueLink, LessonProgress } from "./path-progress";

type Copy = typeof learnPathEn;

export function PathChapters({ dream, view, compat, lang, copy, interviewStates }: {
  dream: string;
  view: LearningPathView;
  compat: Compat | null;
  lang: Lang;
  copy: Copy;
  interviewStates: ReadonlyMap<string, InterviewGateState>;
}) {
  const currentId = currentPathChapterId(view);
  return (
    <>
      <PageHeader icon={Route} tone="flame" title={copy.title(dream)} />
      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
        <div className="min-w-0 flex-1">
          {view.nextLesson && (
            <p className="mb-2 text-lg font-bold wrap-break-word text-heading">
              <span className="sr-only">{copy.hub.nextLesson}. </span>{view.nextLesson.title}
            </p>
          )}
          <LessonProgress {...view.progress} label={copy.lessonProgress(view.progress.done, view.progress.total)} />
        </div>
        {view.nextLesson && <ContinueLink lessonId={view.nextLesson.id} label={copy.continue} />}
      </Card>
      {compat && <CompatBar compat={compat} lang={lang} />}
      <div className="space-y-2 sm:space-y-3">
        {view.chapters.map((chapter, index) => (
          <Chapter key={chapter.id} chapter={chapter} index={index + 1} currentId={currentId}
            copy={copy} lang={lang} interviewState={interviewStates.get(chapter.id) ?? { kind: "not_owned" }} />
        ))}
      </div>
    </>
  );
}

const summaryRow = "min-h-11 cursor-pointer list-none rounded-xl hover:bg-surface-2 focus-visible:-outline-offset-2 [&::-webkit-details-marker]:hidden";

function Chapter({ chapter, index, currentId, copy, lang, interviewState }: {
  chapter: PathChapterView;
  index: number;
  currentId: string | undefined;
  copy: Copy;
  lang: Lang;
  interviewState: InterviewGateState;
}) {
  const isCurrent = chapter.id === currentId;
  const state = pathChapterState(chapter, currentId);
  const title = copy.chapterTitle(index, chapter.title);
  const level = copy.levels[chapter.level];
  const { done, total } = chapter.progress;
  const count = state === "upcoming" ? copy.lessonCount(total) : copy.chapterLessonCount(done, total);
  const status = copy.chapterStates[state];

  return (
    <details id={`chapter-${chapter.id}`} open={isCurrent}
      className="group/chapter rounded-2xl border border-border bg-surface shadow-card">
      <summary aria-label={`${title}. ${level}. ${count}. ${status}.`} className={`${summaryRow} px-3 py-2.5 sm:px-5`}>
        <h2 className="flex min-h-6 items-center gap-2.5">
          <ChevronRight size={18} className="shrink-0 text-muted group-open/chapter:rotate-90" aria-hidden="true" />
          <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <span className="min-w-0 text-base font-bold wrap-break-word sm:text-lg">{title}</span>
            <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-sm font-medium text-muted">
              <Tag tone="night">{level}</Tag>
              <span>{count}</span>
              <span className={state === "current" ? "font-semibold text-flame-ink" : undefined}>{status}</span>
            </span>
          </span>
        </h2>
      </summary>
      <div className="space-y-4 border-t border-border px-3 pt-4 pb-4 sm:px-5 sm:pb-5">
        {chapter.goal && <p className="text-sm leading-relaxed text-muted">{chapter.goal}</p>}
        <LessonProgress {...chapter.progress} label={copy.lessonProgress(done, total)} />
        {chapter.testOut && (
          <p className="rounded-xl bg-lagoon-soft px-3 py-2.5 text-sm text-lagoon-ink">
            {chapter.skipped ? copy.skipped : copy.testOut}
          </p>
        )}
        {chapter.progress.total === 0 && <p className="text-sm text-muted">{copy.noLessons}</p>}
        {chapter.steps.length > 0 && (
          <ol role="list" className="max-sm:divide-y max-sm:divide-border sm:space-y-4">
            {chapter.steps.map((step) => <Step key={step.id} step={step} collapseFinished={isCurrent} copy={copy} />)}
          </ol>
        )}
        <div className="border-t border-border pt-4">
          <InterviewGateStatus chapterId={chapter.id} lang={lang} state={interviewState} />
        </div>
      </div>
    </details>
  );
}

function Step({ step, collapseFinished, copy }: {
  step: PathChapterView["steps"][number];
  collapseFinished: boolean;
  copy: Copy;
}) {
  const finished = isPathStepFinished(step);
  const content = (
    <>
      {step.description && <p className="mt-1 text-sm leading-relaxed text-muted">{step.description}</p>}
      {step.lessons.length > 0 && (
        <ol role="list" className="mt-3 space-y-1">
          {step.lessons.map((lesson) => <Lesson key={lesson.id} lesson={lesson} copy={copy} />)}
        </ol>
      )}
    </>
  );

  if (collapseFinished && finished) {
    const count = copy.stepProgress(step.lessons.length, step.lessons.length);
    return (
      <li className="sm:rounded-xl sm:border sm:border-border">
        <details className="group/step">
          <summary aria-label={`${step.title}. ${copy.stepDone}. ${count}.`} className={`${summaryRow} px-1 py-2 sm:px-4`}>
            <h3 className="flex min-h-7 items-center gap-2 text-base font-bold">
              <ChevronRight size={16} className="shrink-0 text-muted group-open/step:rotate-90" aria-hidden="true" />
              <Check size={16} className="shrink-0 text-lagoon-ink" aria-hidden="true" />
              <span className="min-w-0 flex-1 wrap-break-word">{step.title}</span>
              <span className="shrink-0 text-sm font-semibold text-muted">{count}</span>
            </h3>
          </summary>
          <div className="px-1 pb-3 sm:px-4">{content}</div>
        </details>
      </li>
    );
  }

  return (
    <li className="px-1 py-3 sm:rounded-xl sm:border sm:border-border sm:p-4">
      <h3 className="flex items-baseline gap-2 text-base font-bold">
        {finished && (
          <>
            <Check size={16} className="shrink-0 self-center text-lagoon-ink" aria-hidden="true" />
            <span className="sr-only">{copy.stepDone}</span>
          </>
        )}
        <span className="min-w-0 wrap-break-word">{step.title}</span>
      </h3>
      {content}
    </li>
  );
}

const lessonRow = "flex min-h-11 items-center gap-2 rounded-lg px-2 py-2 text-sm sm:gap-2.5 sm:px-3";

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
      <a href={`/learn/${lesson.id}`}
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
      </a>
    </li>
  );
}
