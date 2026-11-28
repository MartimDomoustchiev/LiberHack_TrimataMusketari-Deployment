"use client";

import { ArrowLeft, ArrowRight, BookOpen, ExternalLink } from "lucide-react";
import Link from "next/link";
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { reviewAttempt } from "@/app/actions/coach";
import { finishExercise, markLessonRead } from "@/app/actions/learn-exercise";
import { MentorPanel } from "@/components/coach/mentor-panel";
import { ReviewTest } from "@/components/coach/review-test";
import { TutorPanel } from "@/components/learn/tutor/tutor-panel";
import { VoiceControls } from "@/components/learn/voice/voice-controls";
import { btn, btnGhost, Card, PageHeader, Tag } from "@/components/ui";
import type { MentorReviewResult } from "@/lib/coach/mentor";
import { DICTS, type Lang } from "@/lib/i18n/dictionaries";
import type { FinishExerciseResult, LessonView, VoiceCommand, VoiceItem, VoicePosition } from "@/lib/learn/api";
import { UNANSWERED } from "@/lib/learn/exercise";
import { ExerciseQuestion } from "./exercise-question";

type Position = { mode: "lesson" | "exercise"; index: number };
type Submission =
  | { state: "saving" }
  | { state: "error"; error: string }
  | { state: "done"; result: Extract<FinishExerciseResult, { ok: true }> }
  /** Unsaved fallback exercise (the AI was busy): scored here, no points, nothing sent to the server. */
  | { state: "practice"; correct: number; total: number };

export function LessonPlayer({ lesson, lang }: { lesson: LessonView; lang: Lang }) {
  const { sections, exercise, sources } = lesson.content;
  const copy = DICTS[lang].learn.player;
  const spoken = DICTS[lesson.lang].learn.player;
  const nextLessonHref = lesson.nextLessonId ? `/learn/${lesson.nextLessonId}` : null;
  // openLesson returns fallback questions (ids "fallback-q…") without saving them when the AI is busy, so the
  // server has nothing to score them against: they are practice only.
  const practiceOnly = exercise.length > 0 && exercise.every((q) => q.id.startsWith("fallback-"));

  const [position, setPosition] = useState<Position>({ mode: "lesson", index: 0 });
  const [responses, setResponses] = useState(() => exercise.map(() => ({ chosen: UNANSWERED, checked: false })));
  const [readingError, setReadingError] = useState<string>();
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [review, setReview] = useState<MentorReviewResult>();
  const submitted = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const previousScreen = useRef("lesson:0");
  const reading = useRef({ visibleSince: null as number | null, elapsedMs: 0, replays: 0, ending: false, seen: new Set([sections[0].id]) });

  const { index, mode } = position;
  const section = sections[index];
  const question = exercise[index];
  const response = responses[index];
  const lastSection = index === sections.length - 1;
  const isReading = submission === null && mode === "lesson";
  const screen = submission?.state ?? `${mode}:${index}`;
  const voiceItem = useMemo<VoiceItem>(() => mode === "lesson"
    ? { mode, id: section.id, text: section.speakable }
    : { mode, id: question.id, text: [
      question.prompt.replaceAll("___", spoken.blank),
      question.options.map((option, i) => `${spoken.letters[i]}) ${option}`).join(", "),
    ].join("\n") }, [mode, section, question, spoken]);

  useEffect(() => {
    if (previousScreen.current === screen) return;
    previousScreen.current = screen;
    heading.current?.focus();
    if (isReading) {
      const metrics = reading.current;
      if (metrics.seen.has(section.id)) metrics.replays++;
      metrics.seen.add(section.id);
    }
  }, [isReading, screen, section?.id]);

  useEffect(() => {
    if (!isReading) return;
    const metrics = reading.current;
    metrics.ending = false;
    function pause() {
      if (metrics.visibleSince === null) return;
      metrics.elapsedMs += performance.now() - metrics.visibleSince;
      metrics.visibleSince = null;
    }
    function trackVisibility() {
      if (document.visibilityState === "visible") metrics.visibleSince ??= performance.now();
      else pause();
    }
    trackVisibility();
    document.addEventListener("visibilitychange", trackVisibility);
    return () => {
      document.removeEventListener("visibilitychange", trackVisibility);
      pause();
    };
  }, [isReading]);

  const resume = useCallback((saved: VoicePosition) => {
    const itemId = saved.mode === "exercise" ? saved.questionId ?? saved.sectionId : saved.sectionId;
    const items = saved.mode === "lesson" ? sections : exercise;
    const index = items.findIndex(({ id }) => id === itemId);
    if (index >= 0 && !submitted.current) setPosition({ mode: saved.mode, index });
  }, [sections, exercise]);

  function nextSection() {
    if (!lastSection) {
      setPosition({ mode: "lesson", index: index + 1 });
      return;
    }
    const metrics = reading.current;
    if (metrics.ending) return;
    metrics.ending = true;
    const visibleMs = metrics.visibleSince === null ? 0 : performance.now() - metrics.visibleSince;
    const seconds = Math.floor((metrics.elapsedMs + visibleMs) / 1000);
    const replays = metrics.replays;
    metrics.visibleSince = null;
    metrics.elapsedMs = 0;
    metrics.replays = 0;
    setPosition({ mode: "exercise", index: 0 });
    startTransition(async () => {
      try {
        const marked = await markLessonRead(lesson.id, seconds, replays);
        setReadingError(marked.ok ? undefined : marked.error);
      } catch {
        setReadingError(copy.readFailed);
      }
    });
  }

  function back() {
    if (index > 0) setPosition({ mode, index: index - 1 });
    else if (mode === "exercise") setPosition({ mode: "lesson", index: sections.length - 1 });
  }

  function answer(option: number) {
    if (mode !== "exercise" || !Number.isInteger(option) || question.options[option] === undefined) return;
    setResponses((current) => current.map((item, i) => i === index && !item.checked ? { ...item, chosen: option } : item));
  }

  function advanceExercise() {
    if (submitted.current || response.chosen === UNANSWERED) return;
    if (!response.checked) {
      setResponses((current) => current.map((item, i) => i === index ? { ...item, checked: true } : item));
      return;
    }
    if (index < exercise.length - 1) {
      setPosition({ mode: "exercise", index: index + 1 });
      return;
    }

    submitted.current = true;
    const answers = responses.map((item) => item.checked ? item.chosen : UNANSWERED);
    if (practiceOnly) {
      const correct = exercise.filter((q, i) => answers[i] === q.answer).length;
      setSubmission({ state: "practice", correct, total: exercise.length });
      return;
    }
    setSubmission({ state: "saving" });
    startTransition(async () => {
      let result: FinishExerciseResult;
      try {
        result = await finishExercise(lesson.id, JSON.stringify(answers));
      } catch {
        result = { ok: false, error: copy.saveFailed };
      }
      if (!result.ok) {
        setSubmission({ state: "error", error: result.error });
        return;
      }
      setSubmission({ state: "done", result });
      try {
        setReview(await reviewAttempt(result.attemptId));
      } catch {
        setReview({ ok: false, error: copy.mentorFailed });
      }
    });
  }

  function onCommand(command: VoiceCommand) {
    if (submitted.current) return;
    switch (command.type) {
      case "back": back(); break;
      case "next":
        if (mode === "lesson") nextSection();
        else advanceExercise();
        break;
      case "answer": answer(command.index); break;
      case "truefalse":
        if (mode === "exercise" && question.kind === "truefalse") {
          const fallbackIndex = command.value ? 0 : 1;
          const label = DICTS[lesson.lang].quiz.trueFalse[fallbackIndex].toLowerCase();
          const option = question.options.findIndex((text) => text.trim().replace(/[.!?]$/, "").toLowerCase() === label);
          answer(option >= 0 ? option : fallbackIndex);
        }
        break;
      case "repeat":
        if (mode === "lesson") reading.current.replays++;
        break;
    }
  }

  const progressText = isReading ? copy.section(index + 1, sections.length) : copy.question(index + 1, exercise.length);
  return (
    <div className="mx-auto max-w-3xl space-y-5 sm:space-y-6">
      <header>
        <Link href="/path" className="mb-3 inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-semibold text-muted hover:text-heading">
          <ArrowLeft size={16} aria-hidden="true" /> {copy.backToPath}
        </Link>
        <PageHeader icon={BookOpen} tone="lagoon" title={lesson.title} subtitle={lesson.stepTitle} />
      </header>

      <div role="status" className={readingError ? "rounded-xl bg-sun-soft px-4 py-3 text-sm text-sun-ink" : "sr-only"}>{readingError}</div>

      {submission?.state === "saving" && (
        <Card><h2 ref={heading} tabIndex={-1} role="status" className="font-sans text-sm font-semibold">{copy.saving}</h2></Card>
      )}
      {submission?.state === "error" && (
        <Card className="space-y-4">
          <h2 ref={heading} tabIndex={-1} role="alert" className="text-lg font-bold">{submission.error}</h2>
          <Link href="/path" className={`${btnGhost} min-h-11`}>{copy.backToPath}</Link>
        </Card>
      )}
      {submission?.state === "practice" && (
        <Card className="space-y-4 border-sun/40">
          <h2 ref={heading} tabIndex={-1} className="text-xl font-bold sm:text-2xl">{copy.results}</h2>
          <p className="text-lg font-semibold text-heading tabular-nums">{copy.score(submission.correct, submission.total)}</p>
          <p role="status" className="rounded-xl bg-sun-soft px-4 py-3 text-sm text-sun-ink">{copy.practiceNote}</p>
          <Link href="/path" className={`${btnGhost} min-h-11`}>{copy.backToPath}</Link>
        </Card>
      )}
      {submission?.state === "done" && (
        <>
          <Card className="space-y-3 border-lagoon/40">
            <h2 ref={heading} tabIndex={-1} className="text-xl font-bold sm:text-2xl">{copy.results}</h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <p className="text-lg font-semibold text-heading tabular-nums">{copy.score(submission.result.correct, submission.result.total)}</p>
              <Tag tone="lagoon">{copy.xp(submission.result.xp)}</Tag>
              {submission.result.correct === submission.result.total && <Tag tone="sun">{copy.perfect}</Tag>}
            </div>
          </Card>
          <MentorPanel
            lessonId={lesson.id} attemptId={submission.result.attemptId} lang={lang} loading={review === undefined}
            result={review} concepts={lesson.concepts} nextActionHref={nextLessonHref ?? "/path"}
          />
          <ReviewTest attemptId={submission.result.attemptId} lang={lang} />
          <div className="flex flex-wrap gap-2">
            {nextLessonHref && <Link href={nextLessonHref} className={`${btn} min-h-11`} prefetch={false}>{copy.nextLesson}<ArrowRight size={16} aria-hidden="true" /></Link>}
            <Link href="/path" className={`${btnGhost} min-h-11`}>{copy.backToPath}</Link>
          </div>
        </>
      )}

      {!submission && (
        <>
          <Card className="space-y-5 sm:space-y-6">
            <div>
              <p className="mb-2 text-sm font-semibold text-muted tabular-nums" aria-hidden="true">{progressText}</p>
              <div role="progressbar" aria-label={progressText} aria-valuenow={index + 1} aria-valuemin={0}
                aria-valuemax={isReading ? sections.length : exercise.length} className="h-2 overflow-hidden rounded-full bg-lagoon-soft">
                <div className="h-full rounded-full bg-lagoon motion-safe:transition-[width]" style={{ width: `${100 * (index + 1) / (isReading ? sections.length : exercise.length)}%` }} />
              </div>
            </div>

            {isReading ? (
              <>
                <article lang={lesson.lang} className="space-y-4">
                  <h2 ref={heading} tabIndex={-1} className={`scroll-mt-24 text-xl leading-snug font-bold wrap-anywhere sm:text-2xl ${section.heading ? "" : "sr-only"}`}>
                    {section.heading || <span lang={lang}>{progressText}</span>}
                  </h2>
                  {section.body.trim().split(/\r?\n(?:[^\S\r\n]*\r?\n)+/).map((paragraph, i) => (
                    <p key={i} className="whitespace-pre-line leading-relaxed wrap-anywhere">{paragraph}</p>
                  ))}
                </article>
                {lastSection && sources.length > 0 && (
                  <section className="space-y-2 rounded-xl border border-border bg-surface-2 px-4 py-3">
                    <h3 className="text-sm font-bold">{copy.sources}</h3>
                    <ul className="space-y-2 text-sm">
                      {sources.map((source, i) => {
                        const title = source.year === null ? source.title : `${source.title} (${source.year})`;
                        return <li key={`${source.openalexId}-${i}`} className="wrap-anywhere">
                          {/^https?:\/\//i.test(source.url) ? (
                            <a href={source.url} target="_blank" rel="noreferrer" aria-label={copy.sourceLink(title)}
                              className="inline-flex max-w-full items-baseline gap-2 rounded-sm font-medium text-heading underline decoration-border underline-offset-4 hover:decoration-current">
                              <span>{title}</span><ExternalLink size={13} className="shrink-0" aria-hidden="true" />
                            </a>
                          ) : title}
                        </li>;
                      })}
                    </ul>
                  </section>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                  <button type="button" className={`${btnGhost} min-h-11`} disabled={index === 0} onClick={back}>
                    <ArrowLeft size={16} aria-hidden="true" /> {copy.back}
                  </button>
                  <button type="button" className={`${btn} min-h-11`} onClick={nextSection}>
                    {lastSection ? copy.startExercise : copy.next} <ArrowRight size={16} aria-hidden="true" />
                  </button>
                </div>
              </>
            ) : (
              <ExerciseQuestion
                question={question} lang={lang} contentLang={lesson.lang} chosen={response.chosen} checked={response.checked}
                headingRef={heading} onAnswer={answer} onContinue={advanceExercise} onBack={back}
              />
            )}
            <VoiceControls lessonId={lesson.id} lang={lesson.lang} onCommand={onCommand} onResume={resume} item={voiceItem} />
          </Card>
          {isReading
            ? <TutorPanel lessonId={lesson.id} lang={lang} mode="lesson" sectionId={section.id} />
            : <TutorPanel lessonId={lesson.id} lang={lang} mode="exercise" questionId={question.id} checked={response.checked} />}
        </>
      )}
    </div>
  );
}
