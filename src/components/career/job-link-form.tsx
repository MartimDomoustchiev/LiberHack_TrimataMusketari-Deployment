"use client";

import { startTransition, useActionState, useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ClipboardPaste, Link2 } from "lucide-react";
import { importJobLink, importJobText } from "@/app/actions/career-jobs";
import { MorphButton } from "@/components/career/morph-button";
import { Card, btnGhost, hint, input, label as labelClass } from "@/components/ui";
import "@/styles/career.css";
import type { JobsLabels } from "@/lib/i18n/career/jobs";
import { pollRun } from "@/lib/jobs/poll";

/**
 * "Paste a job link" and its fallback "Paste the job text instead". A link that is already known opens its job page
 * at once (the server action redirects). Otherwise the action starts ONE actor run, and this component polls it
 * ("Reading the job post…") and opens the job page when the run is done. If the link can't be read, the paste-the-text
 * form opens. Nothing starts by itself: `initialLink` and `initialText` (from the phone's share sheet) only fill the boxes.
 *
 * The forms send through onSubmit + startTransition, not the `action` prop, so React does not clear what the person
 * typed when the server answers with an error (same as ActionForm).
 */
export function JobLinkForm({ labels, initialLink, initialText }: { labels: JobsLabels; initialLink: string | null; initialText: string | null }) {
  const router = useRouter();
  const [linkState, linkAction, linkPending] = useActionState(importJobLink, undefined);
  const [textState, textAction, textPending] = useActionState(importJobText, undefined);
  const [pasteOpen, setPasteOpen] = useState(Boolean(initialText));
  /** The run that failed or gave up: tied to its id, so the next link starts clean. */
  const [failedRun, setFailedRun] = useState<{ id: string; reason?: "not-ready" } | null>(null);
  /** The post was read and its page is opening: the button shows a check for the moment before the page changes. */
  const [opened, setOpened] = useState(false);

  const runId = linkState?.status === "polling" ? linkState.runId : null;
  const failed = failedRun?.id === runId ? failedRun : null;
  const reading = linkPending || (runId !== null && !failed);

  useEffect(() => {
    if (!runId) return;
    const controller = new AbortController();
    void pollRun(
      runId,
      controller.signal,
      (data) => {
        if (data.run.status === "done") {
          const jobId = data.jobs[0]?.id;
          if (jobId) {
            setOpened(true);
            router.push(`/jobs/${jobId}`);
          }
          else setFailedRun({ id: runId });
        } else if (data.run.status === "failed") setFailedRun({ id: runId });
      },
      (reason) => setFailedRun({ id: runId, reason }),
    );
    return () => controller.abort();
  }, [runId, router]);

  function sendLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reading) return;
    const data = new FormData(event.currentTarget);
    startTransition(() => linkAction(data));
  }

  function sendText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (textPending) return;
    const data = new FormData(event.currentTarget);
    startTransition(() => textAction(data));
  }

  const pollMessage = failed?.reason === "not-ready" ? labels.errNotReady : labels.linkFailed;
  const linkMessage = failed ? pollMessage : linkState && linkState.status !== "polling" ? linkState.message : null;
  const showPaste = pasteOpen || failed || linkState?.status === "paste";

  return (
    <div className="space-y-5">
      <Card>
        <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-heading">
          <Link2 size={18} aria-hidden="true" />
          {labels.linkTitle}
        </h2>
        <form onSubmit={sendLink} className="mt-3 space-y-3">
          <div>
            <label htmlFor="job-link" className={labelClass}>
              {labels.linkLabel}
            </label>
            <input
              id="job-link"
              name="link"
              type="text"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              maxLength={2000}
              required
              defaultValue={initialLink ?? ""}
              placeholder={labels.linkPlaceholder}
              className={input}
            />
            <p className={`${hint} fade-in`} style={{ "--i": 2 } as CSSProperties}>{labels.linkHint}</p>
          </div>
          {linkMessage && (
            <p key={linkMessage} role="alert" className="shake rounded-lg bg-surface-2 px-3 py-2 text-sm text-heading">
              {linkMessage}
            </p>
          )}
          {reading && !opened && (
            <p role="status" className="rise flex items-center gap-2 text-sm text-muted">
              <span aria-hidden="true" className="cr-dot bg-brand" data-live="true" />
              {labels.linkBusy}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <MorphButton busy={reading} done={opened} busyLabel={labels.linkBusy}>
              {labels.linkButton}
            </MorphButton>
            {!showPaste && (
              <button type="button" onClick={() => setPasteOpen(true)} aria-expanded={false} className={btnGhost}>
                <ClipboardPaste size={16} aria-hidden="true" />
                {labels.pasteTitle}
              </button>
            )}
          </div>
        </form>
      </Card>

      {showPaste && (
        <Card className="rise">
          <section id="job-paste" aria-labelledby="job-paste-title">
            <h2 id="job-paste-title" className="flex items-center gap-2 font-heading text-lg font-bold text-heading">
              <ClipboardPaste size={18} aria-hidden="true" />
              {labels.pasteTitle}
            </h2>
            <form onSubmit={sendText} className="mt-3 space-y-3">
              <div>
                <label htmlFor="job-text" className={labelClass}>
                  {labels.pasteLabel}
                </label>
                <textarea
                  id="job-text"
                  name="text"
                  rows={8}
                  maxLength={8000}
                  required
                  defaultValue={initialText ?? ""}
                  placeholder={labels.pastePlaceholder}
                  className={`${input} resize-y`}
                />
                <p className={hint}>{labels.pasteHint}</p>
              </div>
              {textState && (
                <p key={textState.message} role="alert" className="shake rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
                  {textState.message}
                </p>
              )}
              <MorphButton busy={textPending} busyLabel={labels.pasteBusy}>
                {labels.pasteButton}
              </MorphButton>
            </form>
          </section>
        </Card>
      )}
    </div>
  );
}
