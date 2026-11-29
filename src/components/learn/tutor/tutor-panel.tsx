"use client";

import { Lightbulb, MessageCircle, Send, Square, X } from "lucide-react";
import { useEffect, useId, useImperativeHandle, useRef, useState, type Ref } from "react";
import { TypingDots } from "@/components/learn/game/typing-dots";
import { btn, btnGhost, btnSoft, input, label, roundIcon } from "@/components/ui";
import { DICTS, type Lang } from "@/lib/i18n/dictionaries";
import type { TutorContext, TutorRequest } from "@/lib/learn/api";
import { MAX_TUTOR_MESSAGE_LENGTH } from "@/lib/learn/tutor";

export type TutorPanelHandle = { open: (opener: HTMLButtonElement) => void };
export type TutorPanelProps = TutorContext & { lang: Lang; panelRef?: Ref<TutorPanelHandle> };

type Turn = { message: string; reply: string };

/** Reset chat state and cancel any outstanding reply when the learner opens another lesson. */
export function TutorPanel(props: TutorPanelProps) {
  return <LessonTutorPanel key={props.lessonId} {...props} />;
}

function LessonTutorPanel({ lang, panelRef, ...context }: TutorPanelProps) {
  const copy = DICTS[lang].learn.tutor;
  const id = useId();
  const opener = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const sendButton = useRef<HTMLButtonElement>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const followReply = useRef(true);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function openTutor(button: HTMLButtonElement) {
    if (!dialog.current || dialog.current.open) return;
    opener.current = button;
    dialog.current.showModal();
    followReply.current = true;
    setOpen(true);
  }

  useImperativeHandle(panelRef, () => ({ open: openTutor }));

  useEffect(() => () => activeRequest.current?.abort(), []);

  useEffect(() => {
    if (open && log.current && followReply.current) log.current.scrollTop = log.current.scrollHeight;
  }, [open, turns, streaming]);

  async function send() {
    const message = draft.trim();
    if (!message || activeRequest.current) return;

    const controller = new AbortController();
    activeRequest.current = controller;
    followReply.current = true;
    setStreaming(true);
    setStopped(false);
    setError(null);
    setDraft("");
    setTurns((current) => [...current, { message, reply: "" }]);

    function appendReply(text: string) {
      if (!text) return;
      setTurns((current) => {
        const last = current[current.length - 1];
        return [...current.slice(0, -1), { ...last, reply: last.reply + text }];
      });
    }

    let hasResponse = false;
    try {
      const body: TutorRequest = { ...context, message };
      const response = await fetch("/api/learn/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        if (!controller.signal.aborted) {
          setError(typeof payload?.error === "string" ? payload.error : copy.unavailable);
          setDraft(message);
          setTurns((current) => current.slice(0, -1));
        }
        return;
      }
      if (!response.body || !response.headers.get("content-type")?.startsWith("text/plain")) {
        setError(copy.unavailable);
        return;
      }

      hasResponse = true;
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      try {
        while (true) {
          const chunk = await reader.read();
          if (controller.signal.aborted) return;
          if (chunk.done) break;
          appendReply(decoder.decode(chunk.value, { stream: true }));
        }
        appendReply(decoder.decode());
      } finally {
        reader.releaseLock();
      }
    } catch {
      if (!controller.signal.aborted) setError(hasResponse ? copy.interrupted : copy.unavailable);
    } finally {
      activeRequest.current = null;
      if (!controller.signal.aborted) setStreaming(false);
    }
  }

  function stop() {
    activeRequest.current?.abort();
    setStreaming(false);
    setStopped(true);
    sendButton.current?.focus();
  }

  const waiting = streaming && !turns[turns.length - 1]?.reply;
  const canSend = !streaming && draft.trim().length > 0;

  return (
    <>
      <button
        type="button"
        className={`${btnSoft} min-h-11 motion-reduce:transition-none`}
        aria-haspopup="dialog"
        aria-controls={id}
        aria-expanded={open}
        onClick={(event) => openTutor(event.currentTarget)}
      >
        <MessageCircle size={16} aria-hidden="true" /> {copy.open}
      </button>

      <dialog
        ref={dialog}
        id={id}
        data-plain
        aria-labelledby={`${id}-title`}
        onClose={() => {
          setOpen(false);
          opener.current?.focus();
        }}
        className="g-drawer fixed inset-auto inset-x-0 bottom-0 m-0 h-[min(42rem,85dvh)] max-h-none w-full max-w-none overflow-hidden rounded-t-2xl border-t border-border bg-surface p-0 text-foreground shadow-lift sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:h-dvh sm:w-[28rem] sm:rounded-none sm:border-l sm:border-t-0"
      >
        <div className="flex h-full flex-col">
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
            <h2 id={`${id}-title`} className="flex items-center gap-2.5 font-heading text-lg font-bold text-heading">
              <MessageCircle className="text-accent-text" size={20} aria-hidden="true" /> {copy.open}
            </h2>
            <button
              type="button"
              aria-label={copy.close}
              className={`${roundIcon} motion-reduce:transition-none`}
              onClick={() => dialog.current?.close()}
            >
              <X size={20} aria-hidden="true" />
            </button>
          </header>

          <div
            ref={log}
            role="log"
            aria-label={copy.conversation}
            aria-live="polite"
            tabIndex={0}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 focus-visible:-outline-offset-2 sm:px-5"
            onScroll={({ currentTarget }) => {
              followReply.current = currentTarget.scrollHeight - currentTarget.scrollTop - currentTarget.clientHeight < 48;
            }}
          >
            {turns.length === 0 && <p className="text-sm leading-relaxed text-muted">{copy.empty}</p>}
            {turns.map(({ message, reply }, index) => (
              <div key={index} className="mb-4 flex flex-col gap-3">
                <div className="g-bubble-r max-w-[90%] self-end rounded-2xl rounded-br-sm bg-brand-soft px-3.5 py-2.5">
                  <p className="text-xs font-bold text-flame-ink">{copy.learner}</p>
                  <p className="mt-1 text-sm leading-relaxed wrap-break-word whitespace-pre-wrap">{message}</p>
                </div>
                {reply && (
                  <div className="g-bubble-l max-w-[95%] self-start rounded-2xl rounded-bl-sm border border-border bg-surface-2 px-3.5 py-2.5" style={{ animationDuration: "220ms" }}>
                    <p className="text-xs font-bold text-heading">{copy.tutor}</p>
                    <p className="mt-1 text-sm leading-relaxed wrap-break-word whitespace-pre-wrap">{reply}</p>
                  </div>
                )}
              </div>
            ))}
            {waiting && <p className="text-sm text-muted">{copy.waiting} <TypingDots className="ml-1" /></p>}
          </div>

          <div className="shrink-0 space-y-3 border-t border-border px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-5">
            {context.mode === "exercise" && context.checked !== true && (
              <p className="flex items-start gap-2 rounded-xl bg-lagoon-soft px-3 py-2 text-sm text-lagoon-ink">
                <Lightbulb size={17} className="mt-0.5 shrink-0" aria-hidden="true" /> {copy.hint}
              </p>
            )}
            {error && <p role="alert" className="g-hint-in rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
            {stopped && <p role="status" className="text-sm text-muted">{copy.stopped}</p>}
            <div>
              <label htmlFor={`${id}-message`} className={label}>{copy.message}</label>
              <textarea
                id={`${id}-message`}
                rows={2}
                maxLength={MAX_TUTOR_MESSAGE_LENGTH}
                aria-describedby={`${id}-count`}
                className={`${input} max-h-32 resize-y motion-reduce:transition-none`}
                value={draft}
                readOnly={streaming}
                onChange={(event) => setDraft(event.currentTarget.value)}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p id={`${id}-count`} className="text-xs tabular-nums text-muted">{copy.count(draft.length, MAX_TUTOR_MESSAGE_LENGTH)}</p>
              <div className="flex gap-2">
                {streaming && (
                  <button type="button" className={`${btnGhost} min-h-11 motion-reduce:transition-none`} onClick={stop}>
                    <Square size={14} aria-hidden="true" /> {copy.stop}
                  </button>
                )}
                <button
                  ref={sendButton}
                  type="button"
                  className={`${btn} min-h-11 motion-reduce:transition-none aria-disabled:cursor-not-allowed aria-disabled:opacity-50`}
                  aria-disabled={!canSend}
                  onClick={send}
                >
                  <Send size={15} aria-hidden="true" /> {copy.send}
                </button>
              </div>
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}
