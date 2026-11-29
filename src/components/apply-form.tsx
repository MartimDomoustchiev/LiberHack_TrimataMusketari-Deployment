"use client";

import { startTransition, useActionState, useState, useTransition, type FormEvent } from "react";
import { Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { draftCoverLetterAction } from "@/app/actions/listings";
import { sendMessage } from "@/app/actions/social";
import { FormMessage } from "@/components/action-form";
import { btnLg, hint, input, label } from "@/components/ui";
import type { ActionState } from "@/lib/form";
import "@/styles/jobs.css";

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

/**
 * The first message to the company of a listing (no applications any more). The AI can suggest a start; it only fills
 * the box when it succeeds, otherwise the text stays. After sending, the conversation opens.
 */
export function ApplyForm({ listingId, recipientId, companyId, labels, max }: { listingId: string; recipientId: string; companyId: string; labels: Labels; max: number }) {
  const router = useRouter();
  const [letter, setLetter] = useState("");
  const [aiNote, setAiNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [drafting, startDraft] = useTransition();
  // counts up each time the AI fills the box: a new key restarts the one-time glow around it
  const [flash, setFlash] = useState(0);
  const [state, formAction, pending] = useActionState(async (prev: ActionState, fd: FormData) => {
    const res = await sendMessage(prev, fd);
    if (res?.ok) router.push(`/messages/c/${companyId}`);
    return res;
  }, undefined as ActionState);

  const over = letter.length > max;
  const near = !over && letter.length >= max * 0.95;
  const fill = Math.min(1, letter.length / max);

  function draft() {
    startDraft(async () => {
      const res = await draftCoverLetterAction(listingId);
      if (res.ok) {
        setLetter(res.text);
        setFlash((n) => n + 1);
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
      <input type="hidden" name="recipient_id" value={recipientId} />
      <div>
        <div className="mb-1.5 flex flex-wrap items-end justify-between gap-2">
          <label htmlFor="cover_letter" className={`${label} mb-0`}>{labels.coverLetter}</label>
          <button
            type="button"
            onClick={draft}
            disabled={drafting || pending}
            aria-busy={drafting}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-lavender px-4 text-sm font-bold text-lagoon-ink transition active:scale-[.97] hover:brightness-95 disabled:opacity-60"
          >
            <Sparkles size={15} aria-hidden="true" className="jb-sparkle" data-on={drafting} />
            {drafting ? labels.aiDrafting : letter.trim() ? labels.aiReplaceHint : labels.aiDraft}
          </button>
        </div>
        <div className="relative">
          <textarea
            id="cover_letter"
            name="body"
            rows={10}
            required
            value={letter}
            onChange={(e) => setLetter(e.target.value)}
            placeholder={labels.coverPh}
            className={input}
            aria-describedby="cover-hint"
            aria-invalid={over}
          />
          {/* while the AI writes: a soft band sweeps over the box; when it is done, one glow */}
          <span className="jb-sweep" data-on={drafting} aria-hidden="true" />
          {flash > 0 && <span key={flash} className="jb-flash" aria-hidden="true" />}
        </div>
        {/* the length as a bar that fills, so the limit can be felt before it is hit */}
        <div className="jb-meter mt-2" data-state={over ? "over" : near ? "near" : "ok"} aria-hidden="true">
          <span style={{ "--p": fill } as React.CSSProperties} />
        </div>
        <p id="cover-hint" className={hint}>
          {labels.coverHint}{" "}
          <span className={`tabular-nums ${over ? "font-bold text-danger" : near ? "font-bold text-sun-ink" : ""}`}>
            ({letter.length}/{max})
          </span>
        </p>
        {over && (
          <p role="alert" className="shake mt-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {labels.tooLong.replace("{n}", String(letter.length - max))}
          </p>
        )}
        {drafting ? (
          <p role="status" className="scale-in mt-2 inline-flex items-center gap-1 rounded-lg bg-lavender px-3 py-2 text-sm text-lagoon-ink">
            {labels.aiDrafting}
            <span className="jb-ellipsis" aria-hidden="true"><i /><i /><i /></span>
          </p>
        ) : aiNote && (
          <p key={aiNote.text} role={aiNote.ok ? "status" : "alert"} className={`${aiNote.ok ? "scale-in" : "shake"} mt-2 rounded-lg px-3 py-2 text-sm ${aiNote.ok ? "bg-lavender text-lagoon-ink" : "bg-danger-soft text-danger"}`}>
            {aiNote.text}
          </p>
        )}
      </div>
      <FormMessage state={state} />
      <button type="submit" disabled={pending || drafting || over || !letter.trim()} aria-busy={pending} className={`${btnLg} w-full disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto`}>
        {pending && <span className="jb-spinner" aria-hidden="true" />}
        {pending ? labels.sending : labels.send}
      </button>
    </form>
  );
}
