"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import type { chooseCareer } from "@/app/actions/career-careers";
import type { educateForJob } from "@/app/actions/career-jobs";
import { FormMessage } from "@/components/action-form";
import { btn, btnGhost } from "@/components/ui";
import "@/styles/career.css";
import type { HandoffLabels } from "@/lib/i18n/career/handoff";
import type { JobsLabels } from "@/lib/i18n/career/jobs";
import { fill } from "@/lib/jobs/format";

function PathHandoffControls({ confirmation, copy, submitLabel, pendingLabel, pending, disabled = false, noteId }: {
  confirmation?: { error?: string; message?: string };
  copy: HandoffLabels;
  submitLabel: string;
  pendingLabel: string;
  pending: boolean;
  disabled?: boolean;
  noteId?: string;
}) {
  const messageId = useId();
  const keepButton = useRef<HTMLButtonElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  // Dismiss only this response so a new request can still ask the user to confirm.
  const [dismissed, setDismissed] = useState<typeof confirmation>();
  const active = confirmation !== dismissed ? confirmation : undefined;

  useEffect(() => {
    if (active) keepButton.current?.focus();
    else if (wasOpen.current) submitButton.current?.focus();
    wasOpen.current = Boolean(active);
  }, [active]);

  return (
    <div
      role={active ? "alertdialog" : undefined}
      aria-label={active ? copy.replacePath : undefined}
      aria-describedby={active ? messageId : undefined}
      className={active ? "scale-in space-y-3 rounded-lg border border-border bg-surface-2 p-3" : undefined}
      onKeyDown={(event) => {
        if (active && !pending && event.key === "Escape") {
          event.preventDefault();
          setDismissed(active);
        }
      }}
    >
      {active && (
        <>
          <input type="hidden" name="replace" value="1" />
          <p id={messageId} className="text-sm text-heading">{active.message ?? active.error}</p>
        </>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {active && (
          <button
            ref={keepButton}
            type="button"
            disabled={pending}
            onClick={() => setDismissed(active)}
            className={`${btnGhost} motion-reduce:transition-none`}
          >
            {copy.keepPath}
          </button>
        )}
        <button
          ref={submitButton}
          type="submit"
          disabled={pending || disabled}
          aria-busy={pending}
          aria-describedby={active ? undefined : noteId}
          className={`${btn} cr-3d aria-busy:cursor-wait motion-reduce:transition-none`}
        >
          {pending ? pendingLabel : active ? copy.replacePath : submitLabel}
        </button>
      </div>
    </div>
  );
}

export function ChooseCareerButton({ id, chooseAction, copy, submitLabel, pendingLabel }: {
  id: string;
  chooseAction: typeof chooseCareer;
  copy: HandoffLabels;
  submitLabel: string;
  pendingLabel: string;
}) {
  const [state, action, pending] = useActionState(chooseAction, undefined);

  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="job_profile_id" value={id} />
      <PathHandoffControls
        confirmation={state?.confirmReplace ? state : undefined}
        copy={copy}
        submitLabel={submitLabel}
        pendingLabel={pendingLabel}
        pending={pending}
      />
      {!state?.confirmReplace && <FormMessage state={state} />}
    </form>
  );
}

/** The id identifies either an external ad or a saved profile for pasted job text. */
export function EducateButton({ kind, id, educateAction, labels, copy, disabled = false }: {
  kind: "external" | "profile";
  id: string;
  educateAction: typeof educateForJob;
  labels: JobsLabels;
  copy: HandoffLabels;
  disabled?: boolean;
}) {
  const [state, action, pending] = useActionState(educateAction, undefined);
  const noteId = useId();

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-muted">{labels.educateHint}</p>
      <PathHandoffControls
        confirmation={state?.status === "confirm-replace" ? state : undefined}
        copy={copy}
        submitLabel={labels.educateButton}
        pendingLabel={labels.educatePending}
        pending={pending}
        disabled={disabled}
        noteId={noteId}
      />
      <div id={noteId} aria-live="polite">
        {disabled && <p className="rise rounded-lg bg-surface-2 px-3 py-2 text-sm text-heading">{labels.educateNoProfile}</p>}
        {state?.status === "not-ready" && <p className="rise rounded-lg bg-surface-2 px-3 py-2 text-sm text-heading">{state.message}</p>}
        {state?.status === "error" && (
          <p className="shake rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {state.message}
          </p>
        )}
        {state?.status === "ok" && (
          <p className="rise flex flex-wrap items-center gap-x-2 rounded-lg bg-success-soft px-3 py-2 text-sm text-success">
            <Check size={16} strokeWidth={3} aria-hidden="true" className="tick-pop shrink-0" />
            {fill(labels.educateOk, { n: state.added })}{" "}
            <Link href="/path" className="font-bold underline">
              {labels.educateOpenPath}
            </Link>
          </p>
        )}
      </div>
    </form>
  );
}
