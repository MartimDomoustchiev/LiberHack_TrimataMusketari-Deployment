"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Trash } from "lucide-react";
import { iconBtn } from "@/components/ui";
import { openDialogFrom } from "@/components/dialog-origin";
import "@/styles/auth.css";

/** `countdown`: the 5-second window of ConfirmDelete is drawn as a bar that runs out along the bottom edge. */
function ConfirmButton({ label, block, fill, countdown }: { label: string; block?: boolean; fill?: boolean; countdown?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      autoFocus
      disabled={pending}
      aria-busy={pending}
      data-center={block || fill ? "true" : undefined}
      className={`${countdown ? "cd-armed " : ""}${
        block
          ? "inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-danger px-5 text-sm font-bold text-surface ring-4 ring-danger/30 transition active:scale-[.98] disabled:opacity-60"
          : fill
            ? "inline-flex min-h-11 w-full items-center justify-center rounded-full bg-danger px-5 text-sm font-bold text-white transition active:scale-[.98] disabled:opacity-60"
            : "inline-flex min-h-11 items-center rounded-full bg-danger px-3 text-xs font-bold text-white transition active:scale-[.97] disabled:opacity-60 lg:min-h-10"
      }`}
    >
      {label}
      {countdown && <span className="cd-bar" aria-hidden="true" />}
    </button>
  );
}

/**
 * Delete (or withdraw) button that asks once more ("Yes, delete") before it does anything.
 * Shows a trash icon, or a small text button when `text` is given.
 */
export function ConfirmDelete({
  action,
  label,
  confirmLabel,
  text,
  block = false,
  fill = false,
}: {
  action: () => Promise<void>;
  label: string;
  confirmLabel: string;
  text?: string;
  /** A wide, fully red rectangle (for deleting an account) instead of the small button. */
  block?: boolean;
  /** Takes the whole width of its cell, the same height as a button next to it (a row of buttons). */
  fill?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 5000);
    return () => clearTimeout(id);
  }, [armed]);

  return (
    // (no reset on blur: Safari doesn't focus tapped buttons, so it would cancel the confirmation)
    <form action={action} className={fill ? "w-full" : undefined}>
      {armed ? (
        <ConfirmButton label={confirmLabel} block={block} fill={fill} countdown />
      ) : text ? (
        <button
          type="button"
          onClick={() => setArmed(true)}
          className={
            block
              ? "inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-danger px-5 text-sm font-bold text-surface transition hover:brightness-110 active:scale-[.98]"
              : fill
                ? "inline-flex min-h-11 w-full items-center justify-center rounded-full bg-danger px-5 text-sm font-bold text-white transition hover:brightness-110 active:scale-[.98]"
                : "inline-flex min-h-11 items-center rounded-full border border-border px-3.5 text-xs font-bold text-muted transition hover:border-danger hover:text-danger lg:min-h-10"
          }
        >
          {text}
        </button>
      ) : (
        <button type="button" onClick={() => setArmed(true)} className={`${iconBtn} hover:text-danger`} aria-label={label} title={label}>
          <Trash size={16} aria-hidden="true" />
        </button>
      )}
    </form>
  );
}

/**
 * Delete that asks in a window in the middle of the screen: a question, the red confirm button and a cancel. For the
 * deletions that cannot be undone (an account). The trigger is a wide red button, like the block variant of ConfirmDelete.
 */
export function ConfirmDialog({ action, label, confirmLabel, cancelLabel, question }: {
  action: () => Promise<void>;
  label: string;
  confirmLabel: string;
  cancelLabel: string;
  question: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const close = () => dialogRef.current?.close();
  return (
    <>
      <button
        type="button"
        onClick={(event) => openDialogFrom(dialogRef.current, event.currentTarget)}
        className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-danger px-5 text-sm font-bold text-surface transition hover:brightness-110 active:scale-[.98]"
      >
        {label}
      </button>
      <dialog
        ref={dialogRef}
        onClick={(event) => {
          if (event.target === dialogRef.current) close();
        }}
        aria-labelledby="confirm-dialog-question"
        className="dlg-grow m-auto w-[min(92vw,26rem)] rounded-2xl border border-border bg-surface p-0 text-foreground shadow-lift backdrop:bg-black/50"
      >
        <div className="space-y-5 p-6">
          <h2 id="confirm-dialog-question" className="font-heading text-xl font-bold text-heading">{question}</h2>
          <div className="flex flex-col gap-2">
            <form action={action}>
              <ConfirmButton label={confirmLabel} block />
            </form>
            <button
              type="button"
              onClick={close}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl border border-border bg-surface px-5 text-sm font-bold text-heading transition hover:bg-surface-2"
            >
              {cancelLabel}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
