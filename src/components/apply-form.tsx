"use client";

import { startTransition, useActionState, useState, useTransition, type FormEvent } from "react";
import { Sparkles } from "lucide-react";
import { applyToListing, draftCoverLetterAction } from "@/app/actions/listings";
import { FormMessage } from "@/components/action-form";
import { btnLg, hint, input, label } from "@/components/ui";
import type { ActionState } from "@/lib/form";

type Labels = {
  coverLetter: string;
  coverPh: string;
  coverHint: string;
  aiDraft: string;
  aiDrafting: string;
  aiDrafted: string;
  aiReplaceHint: string;
  send: string;
  sending: string;
  /** "{n}" is replaced by how many characters are over the limit */
  tooLong: string;
};

/** Cover letter + send. The AI draft only fills the box when it succeeds; otherwise the text stays. */
export function ApplyForm({ listingId, labels, max }: { listingId: string; labels: Labels; max: number }) {
  const [letter, setLetter] = useState("");
  const [aiNote, setAiNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [drafting, startDraft] = useTransition();
  const [state, formAction, pending] = useActionState(async (prev: ActionState, fd: FormData) => applyToListing(prev, fd), undefined as ActionState);

  const over = letter.length > max;
  const near = !over && letter.length >= max * 0.95;

  function draft() {
    startDraft(async () => {
      const res = await draftCoverLetterAction(listingId);
      if (res.ok) {
        setLetter(res.text);
        setAiNote({ ok: true, text: labels.aiDrafted });
      } else {
        setAiNote({ ok: false, text: res.error });
      }
    });
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fd = new FormData(event.currentTarget);
    startTransition(() => formAction(fd));
  }

  return (
    <form onSubmit={onSubmit} method="post" className="space-y-4">
      <input type="hidden" name="listing_id" value={listingId} />
      <div>
        <div className="mb-1.5 flex flex-wrap items-end justify-between gap-2">
          <label htmlFor="cover_letter" className={`${label} mb-0`}>{labels.coverLetter}</label>
          <button
            type="button"
            onClick={draft}
            disabled={drafting || pending}
            aria-busy={drafting}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-lavender px-4 text-sm font-bold text-lagoon-ink transition hover:brightness-95 disabled:opacity-60"
          >
            <Sparkles size={15} aria-hidden="true" />
            {drafting ? labels.aiDrafting : letter.trim() ? labels.aiReplaceHint : labels.aiDraft}
          </button>
        </div>
        <textarea
          id="cover_letter"
          name="cover_letter"
          rows={10}
          value={letter}
          onChange={(e) => setLetter(e.target.value)}
          placeholder={labels.coverPh}
          className={input}
          aria-describedby="cover-hint"
          aria-invalid={over}
        />
        <p id="cover-hint" className={hint}>
          {labels.coverHint}{" "}
          <span className={`tabular-nums ${over ? "font-bold text-danger" : near ? "font-bold text-sun-ink" : ""}`}>
            ({letter.length}/{max})
          </span>
        </p>
        {over && (
          <p role="alert" className="mt-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {labels.tooLong.replace("{n}", String(letter.length - max))}
          </p>
        )}
        {aiNote && (
          <p role={aiNote.ok ? "status" : "alert"} className={`mt-2 rounded-lg px-3 py-2 text-sm ${aiNote.ok ? "bg-lavender text-lagoon-ink" : "bg-danger-soft text-danger"}`}>
            {aiNote.text}
          </p>
        )}
      </div>
      <FormMessage state={state} />
      <button type="submit" disabled={pending || drafting || over} aria-busy={pending} className={`${btnLg} w-full sm:w-auto`}>
        {pending ? labels.sending : labels.send}
      </button>
    </form>
  );
}
