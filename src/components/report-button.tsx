"use client";

import { Flag } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { submitReport } from "@/app/actions/reports";
import { input, label } from "@/components/ui";

export type ReportLabels = { button: string; title: string; reason: string; placeholder: string; submit: string; sending: string };

/** "Report" link that opens a small form. Works for a profile or a conversation. */
export function ReportButton({ reportedId, target, labels }: { reportedId: string; target: "profile" | "message"; labels: ReportLabels }) {
  const id = `report-${target}-${reportedId}`;
  return (
    <details className="group">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-muted transition hover:text-danger [&::-webkit-details-marker]:hidden">
        <Flag size={14} aria-hidden="true" /> {labels.button}
      </summary>
      <div className="mt-3 max-w-md rounded-2xl border border-border bg-surface p-4 shadow-card">
        <p className="mb-3 text-sm font-bold text-heading">{labels.title}</p>
        <ActionForm action={submitReport} submitLabel={labels.submit} pendingLabel={labels.sending} resetOnSuccess>
          <input type="hidden" name="reported_id" value={reportedId} />
          <input type="hidden" name="target" value={target} />
          <div>
            <label htmlFor={id} className={label}>{labels.reason}</label>
            <textarea id={id} name="reason" rows={3} required minLength={3} maxLength={500} placeholder={labels.placeholder} className={input} />
          </div>
        </ActionForm>
      </div>
    </details>
  );
}
