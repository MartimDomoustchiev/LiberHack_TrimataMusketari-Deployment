"use client";

import { startTransition, useActionState, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { CircleCheck, FileText, Link2 } from "lucide-react";
import { importLinkedIn, importLinkedInPdf } from "@/app/actions/career-linkedin";
import { FormMessage } from "@/components/action-form";
import { FileDrop } from "@/components/career/file-drop";
import { MorphButton } from "@/components/career/morph-button";
import { Card, IconTile, btnGhost, hint, input, label } from "@/components/ui";
import "@/styles/career.css";
import type { ActionState } from "@/lib/form";
import { guardAction } from "@/lib/linkedin/guard-action";
import { fillTemplate, formatCounts } from "@/lib/linkedin/format";
import type { LinkedInText } from "@/lib/linkedin/messages";
import type { FactsCounts } from "@/lib/linkedin/parse";
import { PDF_MAX_BYTES } from "@/lib/linkedin/pdf";

export type ExistingImport = { dateLabel: string; counts: FactsCounts; reimportInHours: number };

const checkbox = "mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand)]";
const checkboxLabel = "flex min-h-11 cursor-pointer items-start gap-3 py-2.5 text-sm font-semibold text-heading";

/**
 * Submits through onSubmit (not the form `action` prop), like ActionForm, so React does not clear what the person
 * typed when the server answers with an error. The form stays mounted while the action runs.
 */
function submitter(dispatch: (formData: FormData) => void, pending: boolean) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const formData = new FormData(event.currentTarget);
    startTransition(() => dispatch(formData));
  };
}

/**
 * A calm "reading" line that screen readers announce. The container is always there, so the text is announced when it
 * appears. The import takes a while (up to about two minutes), so under the words a three-part bar fills as time passes:
 * it does not know the real step, it only shows that the work is moving (the words stay the same).
 */
function Reading({ pending, label: text, hint: sub }: { pending: boolean; label: string; hint: string }) {
  return (
    <div role="status" aria-live="polite">
      {pending && <ReadingCard text={text} sub={sub} />}
    </div>
  );
}

function ReadingCard({ text, sub }: { text: string; sub: string }) {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    const a = window.setTimeout(() => setStage(1), 6000);
    const b = window.setTimeout(() => setStage(2), 22000);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, []);
  return (
    <div className="rise space-y-2.5 rounded-xl bg-surface-2 px-3 py-2.5 text-sm">
      <span className="block">
        <span className="block font-bold text-heading">{text}</span>
        <span className="block text-muted">{sub}</span>
      </span>
      <div className="cr-steps" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <i key={i} data-on={stage > i} data-live={stage === i} />
        ))}
      </div>
    </div>
  );
}

/**
 * The optional "Add your LinkedIn profile" card: a link field, the consent line and box, the PDF alternative, an
 * obvious skip, and the result. It never blocks anything: the page's own form stays the way to finish onboarding.
 */
export function LinkedInImportForm({ text, existing, compact = false }: { text: LinkedInText; existing: ExistingImport | null; compact?: boolean }) {
  const ids = useId();
  // Guarded: a server action that the platform stops after its time limit (or that loses the network) is rejected, and
  // React would send that rejection to the error boundary and replace the whole page. The card shows a calm message instead.
  const guardedUrl = useMemo(() => guardAction(importLinkedIn, text.errFetch), [text.errFetch]);
  const guardedPdf = useMemo(() => guardAction(importLinkedInPdf, text.errPdfRead), [text.errPdfRead]);
  const [urlState, urlAction, urlPending] = useActionState<ActionState, FormData>(guardedUrl, undefined);
  const [pdfState, pdfAction, pdfPending] = useActionState<ActionState, FormData>(guardedPdf, undefined);
  const [skipped, setSkipped] = useState(false);
  const [showPdf, setShowPdf] = useState(false);
  const skippedRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (skipped) skippedRef.current?.focus(); // the button that was pressed is gone: keep focus on the page
  }, [skipped]);

  const done = urlState?.ok ? urlState : pdfState?.ok ? pdfState : null;
  const pdfVisible = showPdf || Boolean(urlState?.error) || Boolean(pdfState?.error);
  const busy = urlPending || pdfPending;
  // After a name mismatch the person may confirm that the profile is theirs (the server then skips the name check)
  const urlNeedsNameConfirm = urlState?.error === text.errNameMismatch;
  const pdfNeedsNameConfirm = pdfState?.error === text.errNameMismatch;
  const labels = {
    experience: text.countExperience,
    education: text.countEducation,
    skills: text.countSkills,
    languages: text.countLanguages,
    certifications: text.countCertificates,
    projects: text.countProjects,
  };
  const Heading = compact ? "h3" : "h2";

  if (skipped) {
    return (
      <Card className="mb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p ref={skippedRef} tabIndex={-1} className="min-w-0 text-sm text-muted outline-none">
            {text.skipped}
          </p>
          <button type="button" onClick={() => setSkipped(false)} className={btnGhost}>
            {text.addAnyway}
          </button>
        </div>
      </Card>
    );
  }

  const canImport = !done && (!existing || existing.reimportInHours === 0);
  const forms = (
    <div className="space-y-5">
      <form onSubmit={submitter(urlAction, urlPending)} method="post" className="space-y-3" aria-busy={urlPending}>
        <div>
          <label htmlFor={`${ids}-url`} className={label}>
            {text.urlLabel}
          </label>
          <input
            id={`${ids}-url`}
            name="linkedin_url"
            type="text"
            inputMode="url"
            autoComplete="url"
            required
            maxLength={800}
            placeholder={text.urlPlaceholder}
            aria-describedby={`${ids}-url-hint`}
            className={input}
          />
          <p id={`${ids}-url-hint`} className={hint}>
            {text.urlHint}
          </p>
        </div>
        <div>
          <p id={`${ids}-consent`} className="mb-2 text-sm text-muted">
            {text.consentLine}
          </p>
          <label className={checkboxLabel}>
            <input type="checkbox" name="consent" required aria-describedby={`${ids}-consent`} className={checkbox} />
            <span>{text.consentCheck}</span>
          </label>
        </div>
        <Reading pending={urlPending} label={text.reading} hint={text.readingHint} />
        <FormMessage state={urlState} />
        {urlNeedsNameConfirm && (
          <label className={checkboxLabel}>
            <input type="checkbox" name="confirm_name" className={checkbox} />
            <span>{text.nameConfirmCheck}</span>
          </label>
        )}
        <MorphButton busy={urlPending} disabled={busy} busyLabel={text.reading}>
          {text.submit}
        </MorphButton>
      </form>

      <div className="border-t border-border pt-4">
        {!pdfVisible ? (
          <button type="button" onClick={() => setShowPdf(true)} className="min-h-11 text-sm font-bold text-heading underline underline-offset-4 hover:text-brand">
            {text.pdfToggle}
          </button>
        ) : (
          <form id={`${ids}-pdf`} onSubmit={submitter(pdfAction, pdfPending)} method="post" className="space-y-3" aria-busy={pdfPending}>
            <div className="flex items-center gap-2">
              <FileText size={18} className="shrink-0 text-muted" aria-hidden="true" />
              <h3 className="font-heading text-base font-bold text-heading">{text.pdfTitle}</h3>
            </div>
            <p className="text-sm text-muted">{text.pdfSteps}</p>
            <div>
              <label htmlFor={`${ids}-pdf-file`} className={label}>
                {text.pdfLabel}
              </label>
              <FileDrop
                id={`${ids}-pdf-file`}
                name="pdf"
                accept="application/pdf,.pdf"
                required
                describedBy={`${ids}-pdf-hint`}
                autoFocus={showPdf}
                // the server refuses anything over 2 MB, but a file over the 3 MB request limit would never reach it: stop it here
                onPick={(node) => {
                  const file = node.files?.[0];
                  const tooBig = Boolean(file && file.size > PDF_MAX_BYTES);
                  node.setCustomValidity(tooBig ? text.errPdfSize : "");
                  if (tooBig) node.reportValidity();
                }}
              />
              <p id={`${ids}-pdf-hint`} className={hint}>
                {text.pdfHint}
              </p>
            </div>
            <label className={checkboxLabel}>
              <input type="checkbox" name="consent" required className={checkbox} />
              <span>{text.pdfConsentCheck}</span>
            </label>
            <Reading pending={pdfPending} label={text.pdfReading} hint={text.readingHint} />
            <FormMessage state={pdfState} />
            {pdfNeedsNameConfirm && (
              <label className={checkboxLabel}>
                <input type="checkbox" name="confirm_name" className={checkbox} />
                <span>{text.nameConfirmCheck}</span>
              </label>
            )}
            <button type="submit" disabled={busy} aria-busy={pdfPending} className={btnGhost}>
              {pdfPending ? text.pdfReading : text.pdfSubmit}
            </button>
          </form>
        )}
      </div>
    </div>
  );

  return (
    <Card className="mb-4">
      <section aria-labelledby={`${ids}-title`} className="space-y-4">
        <div className="flex items-start gap-3">
          <span key={done ? "done" : "idle"} className={`inline-flex ${done ? "tick-pop" : ""}`}>
            <IconTile icon={done ? CircleCheck : Link2} tone="lagoon" size="sm" />
          </span>
          <div className="min-w-0">
            <Heading id={`${ids}-title`} className="font-heading text-lg font-bold text-heading">
              {text.title}
            </Heading>
            <p className="mt-0.5 text-sm text-muted">{text.sub}</p>
          </div>
        </div>

        {done?.message && <div className="rise"><FormMessage state={done} /></div>}

        {existing && !done && (
          <div className="rounded-xl bg-surface-2 px-3 py-2.5 text-sm">
            <p className="font-bold text-heading">{fillTemplate(text.importedOn, { date: existing.dateLabel })}</p>
            {formatCounts(existing.counts, labels) && <p className="text-muted">{formatCounts(existing.counts, labels)}</p>}
            {existing.reimportInHours > 0 && <p className="mt-1 text-muted">{fillTemplate(text.reimportIn, { hours: existing.reimportInHours })}</p>}
          </div>
        )}

        {canImport && existing && (
          <details>
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-bold text-heading underline underline-offset-4 hover:text-brand">{text.update}</summary>
            <div className="mt-3">{forms}</div>
          </details>
        )}
        {canImport && !existing && forms}

        {!existing && !done && (
          <div className="flex justify-start">
            <button type="button" onClick={() => setSkipped(true)} className={btnGhost}>
              {text.skip}
            </button>
          </div>
        )}
      </section>
    </Card>
  );
}
