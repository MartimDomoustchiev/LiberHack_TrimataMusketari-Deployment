"use client";

import { useRef } from "react";
import { Sparkles } from "lucide-react";
import { createLearningPath } from "@/app/actions/learn";
import { ActionForm } from "@/components/action-form";
import { btn, btnGhost, hint, input, label } from "@/components/ui";
import type { CareerDict } from "@/lib/i18n/career";
import "@/styles/career.css";

/** The texts of the dream window: plain strings only, since a client component cannot take the whole dictionary (it has functions). */
export type DreamLabels = CareerDict["careers"]["dream"];

/**
 * "Add a dream": one big button opens a window where the person types the job and confirms it. The server turns it
 * into a career (see `addDreamCareer`); the window closes on success, and the new career shows in "Your goals".
 */
export function CareerDreamForm({ labels: D, maxLength }: { labels: DreamLabels; maxLength: number }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const close = () => dialogRef.current?.close();
  // the window grows out of the button that opened it (origin awareness): the origin is the button's centre, measured from the window
  function open(button: HTMLButtonElement) {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    const from = button.getBoundingClientRect();
    const to = dialog.getBoundingClientRect();
    dialog.style.setProperty("--origin", `${from.left + from.width / 2 - to.left}px ${from.top + from.height / 2 - to.top}px`);
  }

  return (
    <>
      <button type="button" onClick={(event) => open(event.currentTarget)} className={`${btn} cr-3d cr-wand-host min-h-14 w-full text-base`}>
        <span className="cr-wand"><Sparkles size={18} aria-hidden="true" /></span>
        {D.open}
      </button>
      <dialog
        ref={dialogRef}
        onClick={(event) => {
          if (event.target === dialogRef.current) close();
        }}
        aria-labelledby="career-dream-title"
        className="m-auto w-[min(92vw,30rem)] rounded-2xl border border-border bg-surface p-0 text-foreground shadow-lift backdrop:bg-black/50"
      >
        <div className="cr-cta space-y-5 p-6">
          <div>
            <h2 id="career-dream-title" className="font-heading text-xl font-bold text-heading">{D.title}</h2>
            <p className="mt-1 text-sm text-muted">{D.sub}</p>
          </div>
          <ActionForm
            action={createLearningPath}
            submitLabel={D.submit}
            pendingLabel={D.adding}
            resetOnSuccess
            onSuccess={close}
            className="space-y-4"
            secondary={<button type="button" onClick={close} className={btnGhost}>{D.cancel}</button>}
          >
            <div>
              <label htmlFor="career-dream" className={label}>{D.label}</label>
              <input
                id="career-dream"
                name="dream"
                required
                minLength={3}
                maxLength={maxLength}
                autoComplete="off"
                autoFocus
                placeholder={D.placeholder}
                aria-describedby="career-dream-hint"
                className={input}
              />
              <p id="career-dream-hint" className={hint}>{D.hint}</p>
            </div>
          </ActionForm>
        </div>
      </dialog>
    </>
  );
}
