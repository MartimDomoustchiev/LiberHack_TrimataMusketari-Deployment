"use client";

import { ArrowUp, Lightbulb, MessageCircle, Mic, Square, X } from "lucide-react";
import { useEffect, useId, useImperativeHandle, useRef, useState, type Ref } from "react";
import { TypingDots } from "@/components/learn/game/typing-dots";
import { useDictation } from "@/components/learn/tutor/use-dictation";
import { btnGhost, btnSoft, label, roundIcon } from "@/components/ui";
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
  // dictated words are added to the message, never sent by themselves
  const dictation = useDictation(lang, (text) => setDraft((prev) => (prev ? `${prev} ${text}` : text).slice(0, MAX_TUTOR_MESSAGE_LENGTH)));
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
    dictation.stop(); // the mic button is disabled while the reply streams, so it could not be turned off by hand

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
          dictation.stop(); // the dialog stays mounted: without this the mic keeps writing into the hidden box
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
              {/* one chat-style field: the question, the microphone and the send arrow share one rounded box */}
              <div className="flex items-end gap-2 rounded-3xl border border-border bg-surface-2 py-1.5 pr-1.5 pl-4 shadow-card transition focus-within:border-brand focus-within:bg-surface focus-within:ring-4 focus-within:ring-brand/15 motion-reduce:transition-none">
                <textarea
                  id={`${id}-message`}
                  rows={1}
                  maxLength={MAX_TUTOR_MESSAGE_LENGTH}
                  aria-describedby={`${id}-count`}
                  placeholder={copy.placeholder}
                  className="max-h-40 min-h-11 flex-1 resize-none bg-transparent py-2.5 text-base text-foreground outline-none placeholder:text-muted/70 [field-sizing:content] lg:text-[0.95rem]"
                  value={draft}
                  readOnly={streaming}
                  onChange={(event) => setDraft(event.currentTarget.value)}
                  onKeyDown={(event) => {
                    // Enter sends, Shift+Enter starts a new line; while an IME composes text, Enter belongs to the IME
                    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                      event.preventDefault();
                      if (canSend) void send();
                    }
                  }}
                />
                {dictation.supported && (
                  <button
                    type="button"
                    onClick={dictation.toggle}
                    disabled={streaming}
                    aria-pressed={dictation.listening}
                    aria-label={dictation.listening ? copy.dictating : copy.dictate}
                    className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full transition disabled:opacity-40 ${dictation.listening ? "bg-brand-soft text-brand" : "text-muted hover:bg-surface hover:text-heading"}`}
                  >
                    <Mic size={18} aria-hidden="true" className={dictation.listening ? "animate-pulse" : ""} />
                  </button>
                )}
                <button
                  ref={sendButton}
                  type="button"
                  onClick={send}
                  aria-disabled={!canSend}
                  aria-label={copy.send}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-brand text-brand-fg transition hover:brightness-110 aria-disabled:cursor-not-allowed aria-disabled:opacity-40 motion-reduce:transition-none"
                >
                  <ArrowUp size={18} aria-hidden="true" />
                </button>
              </div>
            </div>
            {dictation.failed && <p role="alert" className="text-sm text-danger">{copy.dictateError}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p id={`${id}-count`} className="text-xs tabular-nums text-muted">{copy.count(draft.length, MAX_TUTOR_MESSAGE_LENGTH)}</p>
              {streaming && (
                <button type="button" className={`${btnGhost} min-h-11 motion-reduce:transition-none`} onClick={stop}>
                  <Square size={14} aria-hidden="true" /> {copy.stop}
                </button>
              )}
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}
