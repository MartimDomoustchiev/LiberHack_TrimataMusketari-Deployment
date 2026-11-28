"use client";

import { BookOpen, Check, CircleHelp, Flame, Lightbulb, Map as MapIcon, Star, Volume2, VolumeX, X } from "lucide-react";
import Link from "next/link";
import { startTransition, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEventHandler, type Ref } from "react";
import { reviewAttempt } from "@/app/actions/coach";
import { finishExercise, markLessonRead } from "@/app/actions/learn-exercise";
import { MentorPanel } from "@/components/coach/mentor-panel";
import { ReviewTest } from "@/components/coach/review-test";
import { TutorPanel, type TutorPanelHandle } from "@/components/learn/tutor/tutor-panel";
import { VoiceControls } from "@/components/learn/voice/voice-controls";
import type { ExerciseQuestion } from "@/lib/contracts";
import type { MentorReviewResult } from "@/lib/coach/mentor";
import { DICTS, type Lang } from "@/lib/i18n/dictionaries";
import type { FinishExerciseResult, LessonView, VoiceCommand, VoiceItem, VoicePosition } from "@/lib/learn/api";
import { UNANSWERED } from "@/lib/learn/exercise";
import { buildLevelPlan, careerTheme, fillParts, reasonFor, reminderFor, starsFor, type LevelStep } from "@/lib/learn/game";
import { Confetti } from "./confetti";
import { Fox } from "./fox";
import { buzz, play, setSoundEnabled, soundEnabled, subscribeSound } from "./sound";

/**
 * A lesson played as a level: each card teaches one part of the lesson and is followed straight away by the
 * questions about it. Mistakes come back at the end (for practice), but the server scores only the FIRST answer
 * to every question, in the lesson's own question order, through the same finishExercise action as before.
 */

type Phase = "intro" | "play" | "mistakes" | "end";
type Saved =
  | { state: "saving" }
  | { state: "done"; result: Extract<FinishExerciseResult, { ok: true }> }
  | { state: "error"; error: string }
  | { state: "practice"; correct: number; total: number };

/** The same short phrase for the same question, so it doesn't flicker between renders. */
function pick<T>(list: readonly T[], seed: string): T {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return list[Math.abs(h) % list.length];
}

function clock(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function Level({ lesson, lang }: { lesson: LessonView; lang: Lang }) {
  const { sections, exercise, sources } = lesson.content;
  const copy = DICTS[lang].learn.game;
  const player = DICTS[lang].learn.player;
  const spoken = DICTS[lesson.lang].learn.player;
  const theme = careerTheme(lesson.pathTitle);
  const practiceOnly = exercise.length > 0 && exercise.every((q) => q.id.startsWith("fallback-"));

  const [steps, setSteps] = useState<LevelStep[]>(() => buildLevelPlan(sections, exercise));
  const lastLearn = useMemo(() => steps.reduce((last, s, i) => (s.kind === "learn" ? i : last), -1), [steps]);
  const [phase, setPhase] = useState<Phase>("intro");
  const [cursor, setCursor] = useState(0);
  const [chosen, setChosen] = useState(UNANSWERED);
  const [checked, setChecked] = useState(false);
  const [mistakes, setMistakes] = useState<number[]>([]);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [comboFlash, setComboFlash] = useState(0);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [review, setReview] = useState<MentorReviewResult>();
  const [leaving, setLeaving] = useState(false);
  const [help, setHelp] = useState(false);
  const sound = useSyncExternalStore(subscribeSound, soundEnabled, () => true);
  const [readingError, setReadingError] = useState<string>();
  const [elapsed, setElapsed] = useState(0);
  const [xpShown, setXpShown] = useState(0);

  const first = useRef<number[]>(exercise.map(() => UNANSWERED));
  const startedAt = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const tutor = useRef<TutorPanelHandle>(null);
  const mounted = useRef(false);
  const reading = useRef({ since: null as number | null, ms: 0, replays: 0, sent: false });

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // The current thing on screen: a card, a question of the main round, or a question of the mistakes round.
  const step: LevelStep | undefined = phase === "play" ? steps[cursor] : phase === "mistakes" && mistakes.length ? { kind: "question", question: mistakes[0] } : undefined;
  const section = step?.kind === "learn" ? sections[step.section] : undefined;
  const qIndex = step?.kind === "question" ? step.question : -1;
  const question: ExerciseQuestion | undefined = qIndex >= 0 ? exercise[qIndex] : undefined;
  const isRight = checked && question !== undefined && chosen === question.answer;
  // a lesson without per-option reasons explains a mistake with the sentence of the card that teaches the question
  const reminder = useMemo(() => (question && !question.why ? reminderFor(question, sections) : null), [question, sections]);
  const total = steps.length;
  const done = phase === "end" ? total : phase === "mistakes" ? total : cursor;
  const screenKey = phase === "play" ? `p${cursor}` : phase === "mistakes" ? `m${mistakes.length}-${mistakes[0]}-${checked}` : phase;

  // focus the new screen's heading (screen readers hear it; keyboard users start from it)
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [screenKey]);
  useEffect(() => {
    if (checked) action.current?.focus({ preventScroll: true });
  }, [checked]);

  // time spent on the cards, only while the tab is visible (the reading report the lesson already had)
  const onCard = phase === "play" && step?.kind === "learn";
  useEffect(() => {
    if (!onCard) return;
    const r = reading.current;
    const pause = () => {
      if (r.since !== null) r.ms += performance.now() - r.since;
      r.since = null;
    };
    const track = () => (document.visibilityState === "visible" ? (r.since ??= performance.now()) : pause());
    track();
    document.addEventListener("visibilitychange", track);
    return () => {
      document.removeEventListener("visibilitychange", track);
      pause();
    };
  }, [onCard]);

  const sendReading = useCallback(() => {
    const r = reading.current;
    if (r.sent) return;
    r.sent = true;
    const seconds = Math.floor(r.ms / 1000);
    startTransition(async () => {
      try {
        const marked = await markLessonRead(lesson.id, seconds, r.replays);
        if (mounted.current) setReadingError(marked.ok ? undefined : marked.error);
      } catch {
        if (mounted.current) setReadingError(player.readFailed);
      }
    });
  }, [lesson.id, player.readFailed]);

  const submit = useCallback(() => {
    const answers = exercise.map((_, i) => first.current[i]);
    if (practiceOnly || exercise.length === 0) {
      const correct = exercise.filter((q, i) => answers[i] === q.answer).length;
      setSaved({ state: "practice", correct, total: exercise.length });
      return;
    }
    setSaved({ state: "saving" });
    startTransition(async () => {
      let result: FinishExerciseResult;
      try {
        result = await finishExercise(lesson.id, JSON.stringify(answers));
      } catch {
        result = { ok: false, error: player.saveFailed };
      }
      if (!mounted.current) return;
      if (!result.ok) {
        setSaved({ state: "error", error: result.error });
        return;
      }
      setSaved({ state: "done", result });
      try {
        const review = await reviewAttempt(result.attemptId);
        if (mounted.current) setReview(review);
      } catch {
        if (mounted.current) setReview({ ok: false, error: player.mentorFailed });
      }
    });
  }, [exercise, lesson.id, player.mentorFailed, player.saveFailed, practiceOnly]);

  /** Ends the main round (after its last card OR its last question): every question missed first time comes back. */
  function finishMainRound() {
    const missed = exercise.map((_, i) => i).filter((i) => first.current[i] !== exercise[i].answer);
    setElapsed(performance.now() - startedAt.current);
    if (!reading.current.sent) sendReading();
    submit();
    if (missed.length > 0) {
      setMistakes(missed);
      setPhase("mistakes");
    } else {
      setPhase("end");
      play("win");
    }
    setChosen(UNANSWERED);
    setChecked(false);
  }

  function start() {
    startedAt.current = performance.now();
    play("tap");
    setPhase("play");
    setCursor(0);
  }

  function nextCard() {
    if (phase !== "play" || step?.kind !== "learn") return;
    play("tap");
    if (cursor === lastLearn) sendReading();
    if (cursor + 1 >= total) finishMainRound();
    else setCursor(cursor + 1);
  }

  function choose(option: number) {
    if (!question || checked || question.options[option] === undefined) return;
    play("tap");
    setChosen(option);
  }

  function check() {
    if (!question || checked || chosen === UNANSWERED) return;
    setChecked(true);
    const right = chosen === question.answer;
    if (phase === "play" && first.current[qIndex] === UNANSWERED) first.current[qIndex] = chosen;
    if (right) {
      const next = combo + 1;
      setCombo(next);
      setBestCombo((b) => Math.max(b, next));
      if (next >= 3) {
        setComboFlash((f) => f + 1);
        play("combo");
      } else play("right");
      buzz(18);
    } else {
      setCombo(0);
      play("wrong");
      buzz([40, 60, 40]);
    }
  }

  function proceed() {
    if (!checked || !question) return;
    const right = chosen === question.answer;
    setChosen(UNANSWERED);
    setChecked(false);
    if (phase === "play") {
      if (cursor + 1 >= total) finishMainRound();
      else setCursor(cursor + 1);
      return;
    }
    // the mistakes round: a wrong answer goes to the back of the line until it is right
    const rest = mistakes.slice(1);
    const queue = right ? rest : [...rest, qIndex];
    setMistakes(queue);
    if (queue.length === 0) {
      setPhase("end");
      play("win");
    }
  }

  // voice commands (the read-aloud controls) drive the same actions as the buttons
  function onCommand(command: VoiceCommand) {
    if (phase === "intro" && command.type === "next") return start();
    switch (command.type) {
      case "next":
        if (section) nextCard();
        else if (checked) proceed();
        else check();
        break;
      case "answer":
        choose(command.index);
        break;
      case "truefalse":
        if (question?.kind === "truefalse") {
          const label = DICTS[lesson.lang].quiz.trueFalse[command.value ? 0 : 1].toLowerCase();
          const found = question.options.findIndex((o) => o.trim().replace(/[.!?]$/, "").toLowerCase() === label);
          choose(found >= 0 ? found : command.value ? 0 : 1);
        }
        break;
      case "repeat":
        if (section) reading.current.replays++;
        break;
    }
  }

  // A saved listening position (read aloud earlier): only at the very start of the level, skip ahead to that card or
  // question. Questions that were skipped are asked later in the round, so every question is still answered once.
  const atStart = useRef(true);
  useEffect(() => {
    atStart.current = phase === "intro" || (phase === "play" && cursor === 0 && !checked);
  }, [phase, cursor, checked]);
  const resume = useCallback((pos: VoicePosition) => {
    if (!atStart.current) return;
    const id = pos.mode === "exercise" ? pos.questionId ?? pos.sectionId : pos.sectionId;
    setSteps((current) => {
      const target = current.findIndex((s) => (s.kind === "learn" ? sections[s.section]?.id === id : exercise[s.question]?.id === id));
      if (target <= 0) return current;
      const skippedQuestions = current.slice(0, target).filter((s) => s.kind === "question");
      return [...current.slice(target), ...skippedQuestions];
    });
    startedAt.current = performance.now();
    setCursor(0);
    setPhase("play");
  }, [sections, exercise]);

  // keyboard: 1-4 pick, Enter checks/continues, Escape asks before leaving
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable], [data-game-help]") || e.isComposing || e.repeat) return;
      if (e.key === "Escape") {
        setLeaving((v) => !v);
        return;
      }
      if (leaving) return;
      if (question && !checked && /^[1-4]$/.test(e.key)) {
        e.preventDefault();
        choose(Number(e.key) - 1);
      } else if (e.key === "Enter" && !(t instanceof HTMLButtonElement) && !(t instanceof HTMLAnchorElement)) {
        e.preventDefault();
        if (phase === "intro") start();
        else if (section) nextCard();
        else if (question) (checked ? proceed : check)();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // count the XP up on the victory screen
  const xp = saved?.state === "done" ? saved.result.xp : 0;
  useEffect(() => {
    if (phase !== "end" || xp <= 0) return;
    const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    let f = 0;
    const tick = (now: number) => {
      const k = instant ? 1 : Math.min(1, (now - t0) / 900);
      setXpShown(Math.round(xp * (1 - (1 - k) ** 3)));
      if (k < 1) f = requestAnimationFrame(tick);
    };
    f = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(f);
  }, [phase, xp]);

  const voiceItem = useMemo<VoiceItem>(() => {
    if (question) {
      return {
        mode: "exercise",
        id: question.id,
        text: [question.prompt.replaceAll("___", spoken.blank), question.options.map((o, i) => `${spoken.letters[i]}) ${o}`).join(", ")].join("\n"),
      };
    }
    const s = section ?? sections[0];
    return { mode: "lesson", id: s.id, text: s.speakable };
  }, [question, section, sections, spoken]);

  const toggleSound = () => {
    const next = !sound;
    setSoundEnabled(next);
    if (next) play("tap");
  };

  // ------------------------------------------------------------------ screens

  const score = saved?.state === "done" ? { correct: saved.result.correct, total: saved.result.total } : saved?.state === "practice" ? saved : null;
  const stars = score ? starsFor(score.correct, score.total) : 0;
  const mapHref = `/path?from=${lesson.id}`;

  const askMore: MouseEventHandler<HTMLButtonElement> = (event) => {
    const opener = event.currentTarget;
    // The help panel must be visible before its dialog can enter the top layer.
    setHelp(true);
    requestAnimationFrame(() => tutor.current?.open(opener));
  };

  return (
    <div data-game-level className="fixed inset-0 z-40 flex flex-col bg-background">
      {/* top bar */}
      <div className="mx-auto flex w-full max-w-2xl items-center gap-3 px-4 pb-2 pt-[max(env(safe-area-inset-top),0.75rem)]">
        {phase === "end" ? (
          <Link href={mapHref} prefetch={false} className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-heading" aria-label={copy.toMap}>
            <X size={24} aria-hidden="true" />
          </Link>
        ) : (
          <button type="button" onClick={() => setLeaving(true)} className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-heading" aria-label={copy.leave}>
            <X size={24} aria-hidden="true" />
          </button>
        )}
        <div className="g-bar flex-1" role="progressbar" aria-label={copy.progress(done, total)} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
          <span style={{ width: `${phase === "intro" ? 0 : Math.max(4, (100 * done) / Math.max(1, total))}%` }} />
        </div>
        <div className="relative flex h-11 min-w-11 shrink-0 items-center justify-center" aria-live="polite">
          {combo >= 2 && phase !== "end" && (
            <span key={comboFlash} className={`flex items-center gap-1 rounded-full bg-sun-soft px-2.5 py-1 text-sm font-extrabold text-sun-ink tabular-nums ${comboFlash ? "g-anim-pop" : ""}`}>
              <Flame size={16} aria-hidden="true" className="text-flame" /> {combo}
              <span className="sr-only">{copy.combo(combo)}</span>
            </span>
          )}
        </div>
        <button type="button" onClick={toggleSound} aria-pressed={sound} aria-label={sound ? copy.soundOn : copy.soundOff}
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-heading">
          {sound ? <Volume2 size={20} aria-hidden="true" /> : <VolumeX size={20} aria-hidden="true" />}
        </button>
        {(phase === "play" || phase === "mistakes") && (
          <button type="button" onClick={() => setHelp((v) => !v)} aria-expanded={help} aria-controls="game-help"
            className={`flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-surface-2 ${help ? "bg-lagoon-soft text-lagoon-ink" : "text-muted hover:text-heading"}`}>
            <CircleHelp size={20} aria-hidden="true" /><span className="sr-only">{copy.tools}</span>
          </button>
        )}
      </div>

      {/* the stage */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col px-4 pt-4 pb-6">
          {readingError && <p role="status" className="mb-3 rounded-xl bg-sun-soft px-4 py-2 text-sm text-sun-ink">{readingError}</p>}

          {phase === "intro" && (
            <section className="g-anim-up flex flex-1 flex-col items-center justify-center gap-5 text-center">
              <div className="relative">
                <div aria-hidden="true" className="absolute inset-x-0 bottom-1 mx-auto h-6 w-40 rounded-[50%] bg-accent/15 blur-md" />
                <Fox theme={theme} standing size={150} className="g-anim-bob relative" />
              </div>
              <p className="text-sm font-bold uppercase tracking-wide text-accent-text">{lesson.chapterTitle ?? lesson.pathTitle}</p>
              <h1 ref={heading} tabIndex={-1} lang={lesson.lang} className="max-w-lg text-3xl leading-tight font-extrabold text-heading outline-none sm:text-4xl">{lesson.title}</h1>
              <p className="text-base text-muted" lang={lesson.lang}>{lesson.stepTitle}</p>
              <div className="flex flex-wrap justify-center gap-2 text-sm font-bold">
                <span className="rounded-full bg-lagoon-soft px-3 py-1.5 text-lagoon-ink">{copy.cards(sections.length)}</span>
                <span className="rounded-full bg-sun-soft px-3 py-1.5 text-sun-ink">{copy.questions(exercise.length)}</span>
              </div>
              {lesson.completed && <p className="max-w-sm rounded-xl bg-surface-2 px-4 py-2 text-sm text-muted">{copy.replayNote}</p>}
            </section>
          )}

          {section && (
            <article key={screenKey} className="g-anim-in flex flex-1 flex-col" lang={lesson.lang}>
              <div className="mb-4 flex items-center gap-3">
                <Fox theme={theme} size={52} />
                <span className="rounded-full bg-lagoon-soft px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-lagoon-ink" lang={lang}>{copy.learnTag}</span>
              </div>
              <div className="rounded-3xl border-2 border-border bg-surface p-5 shadow-[0_6px_0_0_var(--border)] sm:p-7">
                <h2 ref={heading} tabIndex={-1} className="text-2xl leading-snug font-extrabold text-heading outline-none wrap-anywhere sm:text-3xl">{section.heading}</h2>
                <div className="mt-4 space-y-4 text-lg leading-relaxed text-foreground">
                  {section.body.trim().split(/\r?\n(?:[^\S\r\n]*\r?\n)+/).map((p, i) => <p key={i} className="whitespace-pre-line wrap-anywhere">{p}</p>)}
                </div>
                {cursor === lastLearn && sources.length > 0 && (
                  <details className="mt-5 rounded-xl bg-surface-2 px-4 py-3 text-sm" lang={lang}>
                    <summary className="cursor-pointer font-bold">{player.sources}</summary>
                    <ul className="mt-2 space-y-1.5">
                      {sources.map((s, i) => {
                        const title = s.year === null ? s.title : `${s.title} (${s.year})`;
                        return <li key={`${s.openalexId}-${i}`} className="wrap-anywhere">{/^https?:\/\//i.test(s.url)
                          ? <a href={s.url} target="_blank" rel="noreferrer" className="underline underline-offset-4" aria-label={player.sourceLink(title)}>{title}</a>
                          : title}</li>;
                      })}
                    </ul>
                  </details>
                )}
              </div>
            </article>
          )}

          {question && (
            <section key={screenKey} className="g-anim-in flex flex-1 flex-col" aria-labelledby="game-q">
              {phase === "mistakes" && (
                <div className="mb-4 rounded-2xl bg-peach-soft px-4 py-3 text-peach-ink">
                  <p className="font-extrabold">{copy.mistakesTitle}</p>
                  <p className="text-sm">{copy.mistakesBody}</p>
                </div>
              )}
              <p className="mb-2 text-sm font-extrabold uppercase tracking-wide text-accent-text">{copy.ask[fillParts(question) ? "fill" : question.kind === "fill" ? "choice" : question.kind]}</p>
              <QuestionView
                question={question} contentLang={lesson.lang} chosen={chosen} checked={checked} headingRef={heading}
                letters={spoken.letters} onChoose={choose} onClear={() => !checked && setChosen(UNANSWERED)} pickLabel={copy.pickWord} blankLabel={spoken.blank}
              />
            </section>
          )}

          {phase === "end" && (
            <EndScreen
              lang={lang} lessonId={lesson.id} theme={theme} saved={saved} stars={stars} xpShown={xpShown}
              elapsed={elapsed} bestCombo={bestCombo} nextHref={lesson.nextLessonId ? `/learn/${lesson.nextLessonId}` : null}
              mapHref={mapHref} headingRef={heading} review={review} concepts={lesson.concepts}
              recap={lesson.content.recap ?? []} contentLang={lesson.lang}
            />
          )}

          {/* help: read aloud and Ask AI, kept mounted so they keep their place and chat */}
          {(phase === "play" || phase === "mistakes") && (
            <div id="game-help" data-game-help hidden={!help} className="mt-6 space-y-4 rounded-2xl border border-border bg-surface p-4">
              <VoiceControls lessonId={lesson.id} lang={lesson.lang} onCommand={onCommand} onResume={resume} item={voiceItem} />
              {question
                ? <TutorPanel lessonId={lesson.id} lang={lang} mode="exercise" questionId={question.id} checked={checked} panelRef={tutor} />
                : <TutorPanel lessonId={lesson.id} lang={lang} mode="lesson" sectionId={(section ?? sections[0]).id} />}
            </div>
          )}
        </div>
      </div>

      {/* bottom: the one big action, or the answer sheet */}
      {phase !== "end" && (
        <div className={`relative z-10 shrink-0 border-t-2 pt-4 pb-[max(env(safe-area-inset-bottom),1rem)] ${
          checked ? (isRight ? "g-anim-sheet border-success bg-success-soft" : "g-anim-sheet border-danger bg-danger-soft") : "border-border bg-surface"
        }`}>
          <div className="mx-auto w-full max-w-2xl px-4">
            <div aria-live="assertive" aria-atomic="true">
              {checked && question && (
                <div className="mb-3 flex items-start gap-3">
                  <span className={`g-anim-pop flex size-10 shrink-0 items-center justify-center rounded-full ${isRight ? "bg-success text-background" : "bg-danger text-background"}`}>
                    {isRight ? <Check size={22} strokeWidth={3} aria-hidden="true" /> : <X size={22} strokeWidth={3} aria-hidden="true" />}
                  </span>
                  <div className="min-w-0">
                    <p className={`text-xl font-extrabold ${isRight ? "text-success" : "text-danger"}`}>
                      {isRight ? pick(copy.right, question.id + combo) : pick(copy.wrong, question.id)}
                    </p>
                    {isRight
                      ? question.explain && <p className="mt-1 text-sm text-foreground" lang={lesson.lang}>{question.explain}</p>
                      : <p className="mt-0.5 font-bold text-heading">{copy.rightAnswer} <span lang={lesson.lang}>{question.options[question.answer]}</span></p>}
                  </div>
                </div>
              )}
              {checked && question && !isRight && (
                <WhyWrong question={question} chosen={chosen} reminder={reminder} lang={lang} contentLang={lesson.lang} onAsk={askMore} />
              )}
            </div>
            {phase === "intro" && <button ref={action} type="button" className="g-btn w-full" onClick={start}>{copy.start}</button>}
            {section && <button ref={action} type="button" className="g-btn w-full" onClick={nextCard}>{copy.gotIt}</button>}
            {question && !checked && <button ref={action} type="button" className="g-btn w-full" disabled={chosen === UNANSWERED} onClick={check}>{copy.check}</button>}
            {question && checked && (
              <button ref={action} type="button" className={`g-btn w-full ${isRight ? "g-btn-success" : "g-btn-danger"}`} onClick={proceed}>{copy.continue}</button>
            )}
          </div>
        </div>
      )}

      {comboFlash > 0 && combo >= 3 && phase !== "end" && (
        <p key={`f${comboFlash}`} aria-hidden="true" className="g-anim-float pointer-events-none fixed inset-x-0 top-20 z-20 text-center text-2xl font-extrabold text-flame drop-shadow-sm">
          {copy.combo(combo)}
        </p>
      )}

      {leaving && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={() => setLeaving(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="leave-title" className="g-anim-up w-full max-w-sm rounded-3xl bg-surface p-6 text-center shadow-lift" onClick={(e) => e.stopPropagation()}>
            <Fox theme={theme} size={84} className="mx-auto" />
            <h2 id="leave-title" className="mt-2 text-xl font-extrabold text-heading">{copy.leaveTitle}</h2>
            <p className="mt-1 text-muted">{copy.leaveBody}</p>
            <div className="mt-5 grid gap-3">
              <button type="button" autoFocus className="g-btn w-full" onClick={() => setLeaving(false)}>{copy.stay}</button>
              <Link href="/path" prefetch={false} className="g-btn g-btn-ghost w-full">{copy.leaveConfirm}</Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ after a wrong answer: a tiny lesson on the mistake

function WhyWrong({ question, chosen, reminder, lang, contentLang, onAsk }: {
  question: ExerciseQuestion;
  chosen: number;
  reminder: string | null;
  lang: Lang;
  contentLang: Lang;
  onAsk: MouseEventHandler<HTMLButtonElement>;
}) {
  const copy = DICTS[lang].learn.game;
  const reason = reasonFor(question, chosen);
  const right = question.options[question.answer];
  const rightWhy = question.explain || reasonFor(question, question.answer);
  const label = "flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide";
  return (
    <div className="mb-3 max-h-[36dvh] space-y-3 overflow-y-auto overscroll-contain rounded-2xl bg-surface px-4 py-3 shadow-[inset_0_0_0_2px_var(--border)]">
      {reason && (
        <div>
          <p className={`${label} text-danger`}><X size={14} strokeWidth={3} aria-hidden="true" /> <span className="wrap-anywhere">{copy.whyNot(question.options[chosen] ?? "")}</span></p>
          <p className="mt-1 text-[0.95rem] leading-snug text-foreground" lang={contentLang}>{reason}</p>
        </div>
      )}
      {rightWhy && (
        <div>
          <p className={`${label} text-success`}><Check size={14} strokeWidth={3} aria-hidden="true" /> <span className="wrap-anywhere">{copy.whyRight(right)}</span></p>
          <p className="mt-1 text-[0.95rem] leading-snug text-foreground" lang={contentLang}>{rightWhy}</p>
        </div>
      )}
      {!reason && reminder && (
        <div>
          <p className={`${label} text-lagoon-ink`}><BookOpen size={14} aria-hidden="true" /> {copy.remember}</p>
          <p className="mt-1 text-[0.95rem] leading-snug text-foreground" lang={contentLang}>{reminder}</p>
        </div>
      )}
      <button type="button" onClick={onAsk} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-accent-text underline underline-offset-4">
        <CircleHelp size={16} aria-hidden="true" /> {copy.askMore}
      </button>
    </div>
  );
}

// ------------------------------------------------------------------ one question

function QuestionView({ question, contentLang, chosen, checked, headingRef, letters, onChoose, onClear, pickLabel, blankLabel }: {
  question: ExerciseQuestion;
  contentLang: Lang;
  chosen: number;
  checked: boolean;
  headingRef: Ref<HTMLHeadingElement>;
  letters: readonly string[];
  onChoose: (i: number) => void;
  onClear: () => void;
  pickLabel: string;
  blankLabel: string;
}) {
  const state = (i: number) => {
    if (!checked) return chosen === i ? "chosen" : "idle";
    if (i === question.answer) return "right";
    if (i === chosen) return "wrong";
    return "dim";
  };
  const gap = fillParts(question);

  if (gap) {
    return (
      <div className="space-y-6" lang={contentLang}>
        <h2 id="game-q" ref={headingRef} tabIndex={-1} className="text-2xl leading-[1.9] font-extrabold text-heading outline-none wrap-anywhere sm:text-3xl">
          {gap[0]}
          <button type="button" disabled={checked || chosen < 0} onClick={onClear} data-filled={chosen >= 0}
            className="g-gap" aria-label={chosen >= 0 ? question.options[chosen] : blankLabel}>
            {chosen >= 0 ? question.options[chosen] : <span aria-hidden="true">&nbsp;</span>}
          </button>
          {gap[1]}
        </h2>
        <div role="group" aria-label={pickLabel} className="flex flex-wrap gap-3">
          {question.options.map((o, i) => (
            <button key={i} type="button" className="g-tile w-auto! min-w-24 justify-center" data-state={chosen === i && !checked ? "dim" : state(i)}
              aria-pressed={chosen === i} disabled={checked} onClick={() => onChoose(i)}>
              {o}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (question.kind === "truefalse" && question.options.length === 2) {
    return (
      <div className="space-y-6" lang={contentLang}>
        <h2 id="game-q" ref={headingRef} tabIndex={-1} className="text-2xl leading-snug font-extrabold text-heading outline-none wrap-anywhere sm:text-3xl">{question.prompt}</h2>
        <div className="grid grid-cols-2 gap-3">
          {question.options.map((o, i) => (
            <button key={i} type="button" className="g-tile min-h-28! flex-col justify-center text-lg" data-state={state(i)} aria-pressed={chosen === i} disabled={checked} onClick={() => onChoose(i)}>
              <span aria-hidden="true" className={`flex size-11 items-center justify-center rounded-full ${i === 0 ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}>
                {i === 0 ? <Check size={24} strokeWidth={3} /> : <X size={24} strokeWidth={3} />}
              </span>
              {o}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6" lang={contentLang}>
      <h2 id="game-q" ref={headingRef} tabIndex={-1} className="text-2xl leading-snug font-extrabold text-heading outline-none wrap-anywhere sm:text-3xl">
        {question.kind === "fill" ? question.prompt.replaceAll("___", "_____") : question.prompt}
      </h2>
      <div className="grid gap-3">
        {question.options.map((o, i) => (
          <button key={i} type="button" className="g-tile" data-state={state(i)} aria-pressed={chosen === i} disabled={checked} onClick={() => onChoose(i)}>
            <span className="g-key" aria-hidden="true">{letters[i] ?? i + 1}</span>
            <span className="min-w-0 flex-1 wrap-anywhere">{o}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ the end of the level

function EndScreen({ lang, lessonId, theme, saved, stars, xpShown, elapsed, bestCombo, nextHref, mapHref, headingRef, review, concepts, recap, contentLang }: {
  lang: Lang;
  lessonId: string;
  theme: ReturnType<typeof careerTheme>;
  saved: Saved | null;
  stars: 0 | 1 | 2 | 3;
  xpShown: number;
  elapsed: number;
  bestCombo: number;
  nextHref: string | null;
  mapHref: string;
  headingRef: Ref<HTMLHeadingElement>;
  review: MentorReviewResult | undefined;
  concepts: LessonView["concepts"];
  recap: readonly string[];
  contentLang: Lang;
}) {
  const copy = DICTS[lang].learn.game;
  const player = DICTS[lang].learn.player;

  if (!saved || saved.state === "saving") {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <Fox theme={theme} standing size={130} className="g-anim-bob" />
        <h1 ref={headingRef} tabIndex={-1} role="status" className="text-xl font-extrabold text-heading outline-none">{copy.saving}</h1>
      </div>
    );
  }
  if (saved.state === "error") {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <Fox theme={theme} size={110} />
        <h1 ref={headingRef} tabIndex={-1} role="alert" className="max-w-md text-xl font-extrabold text-heading outline-none">{saved.error}</h1>
        <Link href={mapHref} prefetch={false} className="g-btn">{copy.toMap}</Link>
      </div>
    );
  }

  const result = saved.state === "done" ? saved.result : null;
  const correct = saved.state === "done" ? saved.result.correct : saved.correct;
  const total = saved.state === "done" ? saved.result.total : saved.total;
  const accuracy = total > 0 ? Math.round((100 * correct) / total) : 0;
  const title = stars >= 1 ? copy.win[stars as 1 | 2 | 3] : copy.practiceTitle;

  return (
    <section className="flex flex-1 flex-col items-center gap-6 text-center">
      {stars >= 1 && <Confetti pieces={stars === 3 ? 190 : 120} />}
      <div className="g-anim-pop relative mt-2">
        <div aria-hidden="true" className="absolute inset-0 -z-10 m-auto size-44 rounded-full bg-accent/20 blur-2xl" />
        <Fox theme={theme} standing cheer size={140} />
      </div>
      <h1 ref={headingRef} tabIndex={-1} className="text-3xl font-extrabold text-heading outline-none sm:text-4xl">{title}</h1>
      <div className="flex items-end justify-center gap-3" role="img" aria-label={copy.stars(stars)}>
        {[1, 2, 3].map((n) => (
          <Star key={n} aria-hidden="true" size={n === 2 ? 64 : 50} strokeWidth={1.5}
            className={`${n <= stars ? "g-anim-star fill-sun text-sun-ink" : "fill-surface-2 text-border"} ${n === 2 ? "-mb-1" : ""}`}
            style={{ animationDelay: `${0.25 + n * 0.22}s` }} />
        ))}
      </div>

      <div className="grid w-full max-w-md grid-cols-3 gap-3">
        <Stat label={copy.xpEarned} value={result ? `+${xpShown}` : "–"} tone="sun" />
        <Stat label={copy.accuracy} value={`${accuracy}%`} tone="success" />
        <Stat label={copy.time} value={clock(elapsed)} tone="lagoon" />
      </div>
      {bestCombo >= 3 && <p className="flex items-center gap-1.5 font-bold text-flame-ink"><Flame size={18} aria-hidden="true" /> {copy.bestCombo}: {bestCombo}</p>}
      {result && result.xp === 0 && <p className="max-w-md rounded-xl bg-surface-2 px-4 py-2 text-sm text-muted">{copy.xpNone}</p>}
      {saved.state === "practice" && <p className="max-w-md rounded-xl bg-sun-soft px-4 py-2 text-sm text-sun-ink">{player.practiceNote}</p>}

      {recap.length > 0 && (
        <div className="g-anim-up w-full max-w-md rounded-2xl border-2 border-border bg-surface p-4 text-left shadow-[0_4px_0_0_var(--border)]">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-heading"><Lightbulb size={18} className="text-sun-ink" aria-hidden="true" /> {copy.recapTitle}</h2>
          <ul className="mt-2 space-y-2" lang={contentLang}>
            {recap.map((point, i) => (
              <li key={i} className="flex gap-2 text-[0.95rem] leading-snug text-foreground">
                <Check size={16} strokeWidth={3} className="mt-0.5 shrink-0 text-success" aria-hidden="true" /> <span className="min-w-0 wrap-anywhere">{point}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid w-full max-w-md gap-3">
        {nextHref && <Link href={nextHref} prefetch={false} className="g-btn w-full">{copy.nextLevel}</Link>}
        <Link href={mapHref} prefetch={false} className={`g-btn w-full ${nextHref ? "g-btn-ghost" : ""}`}><MapIcon size={18} aria-hidden="true" /> {copy.toMap}</Link>
      </div>

      {result && (
        <div className="w-full space-y-4 pt-4 text-left">
          <h2 className="text-center text-lg font-extrabold text-heading">{copy.bonusTitle}</h2>
          <MentorPanel lessonId={lessonId} attemptId={result.attemptId} lang={lang} loading={review === undefined}
            result={review} concepts={concepts} nextActionHref={nextHref ?? mapHref} prefetchNextAction={false} />
          <ReviewTest attemptId={result.attemptId} lang={lang} />
        </div>
      )}
    </section>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone: "sun" | "success" | "lagoon" }) {
  const tones = { sun: "border-sun bg-sun-soft text-sun-ink", success: "border-success bg-success-soft text-success", lagoon: "border-lagoon bg-lagoon-soft text-lagoon-ink" };
  return (
    <div className={`g-anim-up rounded-2xl border-2 px-2 py-3 ${tones[tone]}`}>
      <p className="text-xs font-extrabold uppercase tracking-wide">{label}</p>
      <p className="mt-1 text-2xl font-extrabold tabular-nums">{value}</p>
    </div>
  );
}
