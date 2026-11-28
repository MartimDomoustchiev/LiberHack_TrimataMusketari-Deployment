"use client";

import Link from "next/link";
import { startTransition, useActionState, type FormEvent } from "react";
import { educateForJob } from "@/app/actions/career-jobs";
import { btn } from "@/components/ui";
import type { JobsLabels } from "@/lib/i18n/career/jobs";
import { fill } from "@/lib/jobs/format";

/**
 * "Educate me for this job" (PARALLEL_PLAN.md DEN-6). `kind` says what `id` is: an ad from another site ("external") or
 * a job built from pasted text ("profile"). The server checks both. Until the real learning-path function exists the
 * server answers "not ready" and this shows a calm message instead of an error. `disabled` is used when the job has no
 * saved profile to build a path from.
 */
export function EducateButton({ kind, id, labels, disabled = false }: { kind: "external" | "profile"; id: string; labels: JobsLabels; disabled?: boolean }) {
  const [state, action, pending] = useActionState(educateForJob, undefined);

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || disabled) return;
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }

  return (
    <form onSubmit={send} className="space-y-3">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-muted">{labels.educateHint}</p>
      <button type="submit" disabled={pending || disabled} aria-busy={pending} aria-describedby="educate-note" className={`${btn} aria-busy:cursor-wait`}>
        {pending ? labels.educatePending : labels.educateButton}
      </button>
      <div id="educate-note" aria-live="polite">
        {disabled && <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm text-heading">{labels.educateNoProfile}</p>}
        {state?.status === "not-ready" && <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm text-heading">{state.message}</p>}
        {state?.status === "error" && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
            {state.message}
          </p>
        )}
        {state?.status === "ok" && (
          <p className="rounded-lg bg-success-soft px-3 py-2 text-sm text-success">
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
