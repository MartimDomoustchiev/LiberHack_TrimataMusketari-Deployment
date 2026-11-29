"use client";

import { Check } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, useTransition } from "react";
import { answerReviewQuestion, startReviewTest } from "@/app/actions/review";
import { Burst } from "@/components/learn/game/burst";
import { btn, btnGhost, Card, Skeleton, Tag } from "@/components/ui";
import { mentorPersona } from "@/lib/coach/persona";
import type { ReviewFailure, ReviewFeedback, ReviewState, ReviewSummary } from "@/lib/coach/review";
import { coachCopy } from "@/lib/i18n/coach";
import type { Lang } from "@/lib/i18n/dictionaries";
import { MentorAvatar } from "./mentor-avatar";

type ReviewTestProps = {
  attemptId: string;
  lang: Lang;
  startAction?: typeof startReviewTest;
  answerAction?: typeof answerReviewQuestion;
};

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";
const button = `${btn} ${focus} min-h-11`;

/** Start or resume the exercise review and show one question at a time. */
export function ReviewTest(props: ReviewTestProps) {
  return <ReviewSession key={`${props.attemptId}:${props.lang}`} {...props} />;
}

function ReviewSession({
  attemptId, lang, startAction = startReviewTest, answerAction = answerReviewQuestion,
}: ReviewTestProps) {
  const copy = coachCopy[lang].review;
  const headingId = useId();
  const target = useRef<HTMLDivElement>(null);
  const interacted = useRef(false);
  const mounted = useRef(false);
  const [state, setState] = useState<ReviewState>();
  const [error, setError] = useState<ReviewFailure>();
  const [choice, setChoice] = useState<number>();
  const [checked, setChecked] = useState<{ feedback: ReviewFeedback; next: ReviewState }>();
  const [busy, transition] = useTransition();

  const start = useCallback(() => {
    transition(async () => {
      try {
        const result = await startAction(attemptId);
        if (!mounted.current) return;
        if (result.ok) setState(result.state);
        else setError(result);
      } catch {
        if (mounted.current) setError({ ok: false, reason: "retry", error: copy.retry });
      }
    });
  }, [attemptId, copy.retry, startAction]);

  useEffect(() => {
    mounted.current = true;
    start();
    return () => { mounted.current = false; };
  }, [start]);

  useEffect(() => {
    if (interacted.current) target.current?.focus();
  }, [state, checked]);

  function checkAnswer() {
    if (state?.status !== "question" || choice === undefined || busy) return;
    interacted.current = true;
    setError(undefined);
    transition(async () => {
      try {
        const result = await answerAction(state.reviewTestId, state.question.id, choice);
        if (!mounted.current) return;
        if (result.ok) setChecked({ feedback: result.feedback, next: result.state });
        else setError(result);
      } catch {
        if (mounted.current) setError({ ok: false, reason: "retry", error: copy.retry });
      }
    });
  }

  function nextQuestion() {
    if (!checked) return;
    setState(checked.next);
    setChecked(undefined);
    setChoice(undefined);
  }

  if (error?.reason === "unavailable") return null;
  const progress = state?.status === "question" && copy.progress(state.position, state.total);

  return (
    <section aria-labelledby={headingId}>
      <Card className="space-y-4">
        <div className="flex items-center gap-3">
          <MentorAvatar active={busy} />
          <div>
            <p className="text-xs font-semibold text-muted">{mentorPersona[lang].name}</p>
            <h2 id={headingId} className="text-lg font-bold text-heading">{copy.title}</h2>
          </div>
        </div>

        {!state && !error && (
          <div className="space-y-3">
            <p role="status" className="text-sm text-muted">{copy.loading}</p>
            <div aria-hidden="true" className="space-y-2">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
            </div>
          </div>
        )}
        {error && (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-muted">{error.error}</p>
            {!state && error.reason !== "notFound" && (
              <button type="button" onClick={() => {
                setError(undefined);
                start();
              }} className={`${btnGhost} ${focus} min-h-11`}>
                {copy.tryAgain}
              </button>
            )}
          </div>
        )}

        {state?.status === "clean" && <p role="status" className="font-bold text-heading">{copy.clean}</p>}
        {state?.status === "complete" && (
          <div ref={target} tabIndex={-1} className={focus}>
            <ReviewOutcome summary={state.summary} lang={lang} />
          </div>
        )}

        {state?.status === "question" && (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-muted">
              <span>{progress}</span>
              {state.practice && <Tag tone="night">{copy.practice}</Tag>}
              {state.isFollowUp && <Tag tone="sun">{copy.followUp}</Tag>}
            </div>
            <div
              role="progressbar"
              aria-label={copy.title}
              aria-valuemin={0}
              aria-valuemax={state.total}
              aria-valuenow={state.position}
              aria-valuetext={progress || undefined}
              className="h-2 overflow-hidden rounded-full bg-surface-2"
            >
              <div className="h-full w-full rounded-full bg-brand" style={{ transform: `translateX(${100 * state.position / state.total - 100}%)`, transition: "transform 560ms var(--ease-spring)" }} />
            </div>
            {checked ? (
              <>
                <div
                  ref={target}
                  tabIndex={-1}
                  className={`space-y-2 rounded-xl px-4 py-3 text-sm ${focus} ${
                    checked.feedback.correct ? "scale-in bg-lagoon-soft text-lagoon-ink" : "shake bg-sun-soft text-sun-ink"
                  }`}
                >
                  <h3 className="flex items-center gap-2 font-bold">
                    {checked.feedback.correct && (
                      <span aria-hidden="true" className="tick-pop relative flex size-6 items-center justify-center rounded-full bg-success text-background">
                        <Check size={14} strokeWidth={3} />
                        <Burst count={8} distance={26} />
                      </span>
                    )}
                    {checked.feedback.correct ? copy.correct : copy.incorrect}
                  </h3>
                  <p className="g-hint-in leading-relaxed wrap-break-word">{checked.feedback.explanation}</p>
                  {!checked.feedback.correct && checked.next.status === "question"
                    && checked.next.isFollowUp && checked.next.position === state.position && (
                    <p>
                      <span className="font-bold">{copy.followUp}</span>{" "}
                      {checked.next.question.prompt}
                    </p>
                  )}
                </div>
                <button type="button" className={button} onClick={nextQuestion}>{copy.continue}</button>
              </>
            ) : (
              <div key={state.question.id} ref={target} tabIndex={-1} className={`g-anim-in space-y-4 ${focus}`}>
                <div className="rounded-xl bg-brand-soft px-4 py-3 text-sm text-flame-ink">
                  <h3 className="font-bold">{copy.recap}</h3>
                  <p className="mt-1 leading-relaxed wrap-break-word">{state.question.recap}</p>
                </div>
                <form onSubmit={(event) => {
                  event.preventDefault();
                  checkAnswer();
                }} className="space-y-4">
                  <fieldset disabled={busy} className="min-w-0 space-y-2">
                    <legend className="mb-2 font-bold wrap-break-word text-heading">
                      {state.question.prompt}
                    </legend>
                    {state.question.options.map((option, index) => (
                      <label
                        key={option}
                        className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl
                          border px-3 py-2 text-sm wrap-break-word transition-[transform,box-shadow,background-color,border-color] duration-200
                          ease-[var(--ease-spring)] active:translate-y-0.5 active:shadow-none has-focus-visible:outline-2
                          has-focus-visible:outline-offset-2 has-focus-visible:outline-brand ${
                          choice === index
                            ? "-translate-y-0.5 border-brand bg-brand-soft shadow-[0_3px_0_0_var(--brand)]"
                            : "border-border bg-surface shadow-[0_2px_0_0_var(--border)] hover:-translate-y-px"
                        }`}
                      >
                        <input
                          type="radio"
                          name={headingId}
                          checked={choice === index}
                          onChange={() => setChoice(index)}
                          className="size-4 shrink-0 accent-brand"
                        />
                        <span className="min-w-0">{option}</span>
                      </label>
                    ))}
                  </fieldset>
                  <button type="submit" className={button} disabled={choice === undefined || busy}>
                    {busy ? copy.checking : copy.check}
                  </button>
                  {busy && <span role="status" className="sr-only">{copy.checking}</span>}
                </form>
              </div>
            )}
          </>
        )}
      </Card>
    </section>
  );
}

function ReviewOutcome({ summary, lang }: { summary: ReviewSummary; lang: Lang }) {
  const copy = coachCopy[lang].review;
  const groups = [
    { title: copy.mastered, concepts: summary.mastered, tone: "lagoon" as const },
    { title: copy.stillWeak, concepts: summary.stillWeak, tone: "sun" as const },
  ];
  return (
    <div className="space-y-3">
      <h3 className="font-bold text-heading">{summary.passed ? copy.passed : copy.complete}</h3>
      {groups.filter(({ concepts }) => concepts.length > 0).map(({ title, concepts, tone }) => (
        <div key={title}>
          <h4 className="mb-1 text-sm font-semibold text-muted">{title}</h4>
          <ul className="flex flex-wrap gap-2" role="list">
            {concepts.map(({ tag, label }, i) => <li key={tag} className="tick-pop" style={{ animationDelay: `${i * 60}ms` }}><Tag tone={tone}>{label}</Tag></li>)}
          </ul>
        </div>
      ))}
    </div>
  );
}
