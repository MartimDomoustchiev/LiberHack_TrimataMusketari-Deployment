import type { Ref } from "react";
import type { learnGameEn } from "@/lib/i18n/learn-game";
import type { GradeTaskResult } from "@/lib/learn/api";

export function QuestionActions({
  copy, actionRef, checked, right, ready, continueWithoutCheck, pending, error, onCheck, onContinue,
}: {
  copy: typeof learnGameEn;
  actionRef: Ref<HTMLButtonElement>;
  checked: boolean;
  right: boolean;
  ready: boolean;
  continueWithoutCheck: boolean;
  pending: boolean;
  error?: Extract<GradeTaskResult, { ok: false }>;
  onCheck: () => void;
  onContinue: () => void;
}) {
  if (checked || continueWithoutCheck) {
    const tone = checked ? right ? "g-btn-success" : "g-btn-danger" : "";
    return <button ref={actionRef} type="button" className={`g-btn w-full ${tone}`} data-pop={checked || undefined} onClick={onContinue}>{copy.continue}</button>;
  }
  const unavailable = error?.reason === "ai_unavailable";
  const message = unavailable ? copy.question.gradeUnavailable : error?.error;
  return (
    <>
      <div role="status" aria-atomic="true">
        {pending ? <p className="mb-2 text-sm font-semibold text-muted">{copy.question.grading}</p>
          : message && <p className="g-hint-in mb-2 rounded-xl bg-sun-soft px-3 py-2 text-sm text-sun-ink">{message}</p>}
      </div>
      <div className={error ? "grid grid-cols-2 gap-3" : undefined}>
        <button ref={actionRef} type="button" className="g-btn w-full" data-busy={pending || undefined} disabled={!ready || pending} onClick={onCheck}>
          {unavailable ? copy.question.tryAgain : copy.check}
        </button>
        {error && <button type="button" className="g-btn g-btn-ghost w-full" disabled={pending} onClick={onContinue}>{copy.question.skip}</button>}
      </div>
    </>
  );
}
