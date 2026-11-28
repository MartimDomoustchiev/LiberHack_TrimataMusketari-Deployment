"use client";

import { Send } from "lucide-react";
import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { answerInterview, finishInterview, startInterview } from "@/app/actions/interview";
import { InterviewResultPanel } from "@/components/coach/interview-result";
import { InterviewDictation, InterviewReadAloud } from "@/components/coach/interview-voice-controls";
import { useInterviewVoice } from "@/components/coach/use-interview-voice";
import { btn, Card, input, label } from "@/components/ui";
import {
  INTERVIEW_ANSWER_LIMIT,
  type InterviewActionResult,
  type InterviewSession,
  type SavedInterview,
} from "@/lib/coach/interview";
import { latestQuestion } from "@/lib/coach/interview-voice";
import { coachCopy } from "@/lib/i18n/coach";
import type { Lang } from "@/lib/i18n/dictionaries";

type PendingTask = "start" | "answer" | "finish";

type ChatProps = {
  chapterId: string;
  lang: Lang;
  initialSession?: InterviewSession;
  previous?: SavedInterview;
  preview?: boolean;
};

/** Render and resume a chapter's interview. Preview mode uses an inert fictional transcript. */
export function InterviewChat({ chapterId, lang, initialSession, previous, preview = false }: ChatProps) {
  const copy = coachCopy[lang].interview;
  const [session, setSession] = useState(initialSession);
  const [saved, setSaved] = useState<SavedInterview>();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [task, setTask] = useState<PendingTask>("start");
  const [busy, startTransition] = useTransition();

  const answerId = useId();
  const counterId = useId();
  const history = useRef<HTMLOListElement>(null);
  const sessionSize = session?.transcript.length ?? 0;
  const asking = session?.transcript.at(-1)?.role === "interviewer";
  const voice = useInterviewVoice({
    lang, question: latestQuestion(session?.transcript), locked: busy, readOnly: preview, value: draft, onChange: setDraft,
  });

  useEffect(() => {
    const list = history.current;
    if (list && !preview) list.scrollTop = list.scrollHeight;
  }, [sessionSize, preview]);

  function run(action: PendingTask, request: () => Promise<InterviewActionResult>) {
    if (preview || busy) return;
    setTask(action);
    setError("");
    startTransition(async () => {
      try {
        const result = await request();
        if (!result.ok) {
          setError(result.error);
          if (result.session) {
            if (result.session.transcript.length !== sessionSize) setDraft("");
            setSession(result.session);
          }
          return;
        }
        if ("session" in result) {
          setSession(result.session);
          setDraft("");
        } else {
          setSaved(result.saved);
        }
      } catch {
        setError(copy.actionError);
      }
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || !asking || !draft.trim()) return;
    voice.stop();
    run("answer", () => answerInterview(session.id, draft, session.questionCount));
  }

  function submitResult() {
    if (session) run("finish", () => finishInterview(session.id));
  }

  if (saved) return <InterviewResultPanel saved={saved} lang={lang} />;

  return (
    <div className="space-y-4">
      <Card className="space-y-4">
        {session ? (
          <>
            <p className="text-sm font-semibold text-muted" aria-live="polite">
              {asking ? copy.progress(session.questionCount) : copy.questionsComplete}
            </p>
            <ol
              ref={history}
              aria-label={copy.interviewer}
              aria-live="polite"
              className="max-h-[55vh] space-y-3 overflow-y-auto overscroll-contain pr-1"
            >
              {session.transcript.map(({ role, content }, index) => {
                const candidate = role === "candidate";
                const alignment = candidate ? "ml-auto bg-lagoon-soft" : "mr-auto bg-surface-2";
                return (
                  <li key={index} className={`w-fit max-w-[95%] rounded-2xl px-4 py-2.5 ${alignment}`}>
                    <p className="text-xs font-bold text-heading">
                      {candidate ? copy.candidate : copy.interviewer}
                    </p>
                    <p className="mt-1 text-sm leading-relaxed wrap-break-word whitespace-pre-wrap">
                      {content}
                    </p>
                  </li>
                );
              })}
            </ol>
            {asking && <InterviewReadAloud voice={voice} lang={lang} />}
            {asking ? (
              <form onSubmit={submit} className="border-t border-border pt-4">
                <label htmlFor={answerId} className={label}>{copy.answer}</label>
                <textarea
                  id={answerId}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  className={`${input} min-h-24 resize-y`}
                  maxLength={INTERVIEW_ANSWER_LIMIT}
                  readOnly={busy || preview}
                  aria-describedby={counterId}
                  rows={3}
                />
                <InterviewDictation voice={voice} lang={lang} />
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-3">
                  <span id={counterId} className="text-xs text-muted tabular-nums">
                    {draft.length} / {INTERVIEW_ANSWER_LIMIT}
                  </span>
                  <button className={btn} type="submit" disabled={busy || preview || !draft.trim()}>
                    <Send size={15} aria-hidden="true" /> {copy.send}
                  </button>
                </div>
              </form>
            ) : (
              <button className={btn} type="button" onClick={submitResult} disabled={busy || preview}>
                {copy.finish}
              </button>
            )}
          </>
        ) : (
          <>
            <p className="text-sm text-muted">{copy.intro}</p>
            <button
              className={btn}
              type="button"
              disabled={busy || preview}
              onClick={() => run("start", () => startInterview(chapterId))}
            >
              {copy.start}
            </button>
          </>
        )}
        {busy && <p role="status" className="text-sm font-medium text-muted">
          {task === "finish" ? copy.evaluating : copy.thinking}
        </p>}
        {error && <p role="alert" className="text-sm font-medium text-heading">{error}</p>}
      </Card>
      {previous && !session && (
        <section className="space-y-2">
          <p className="text-sm font-semibold text-muted">{copy.previous}</p>
          <InterviewResultPanel saved={previous} lang={lang} />
        </section>
      )}
    </div>
  );
}
