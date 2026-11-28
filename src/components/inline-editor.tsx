"use client";

import { useRef, useState, type ReactNode } from "react";
import { ActionForm } from "@/components/action-form";
import { btnGhost } from "@/components/ui";
import type { ActionState } from "@/lib/form";

/**
 * An edit form that opens in place (a <details>) and can be left again: a Cancel button and the Esc
 * key close it and bring back the saved values; a successful save closes it too.
 *
 * `showSavedMessage` keeps the success message visible under the closed box (for settings, where the
 * form is hidden again after saving). `clearOnSuccess` also empties the fields (for passwords).
 */
export function InlineEditor({
  summary,
  summaryClassName,
  summaryLabel,
  className,
  formClassName,
  cancelLabel,
  action,
  submitLabel,
  pendingLabel,
  showSavedMessage = false,
  clearOnSuccess = false,
  children,
}: {
  summary: ReactNode;
  summaryClassName: string;
  summaryLabel?: string;
  className?: string;
  formClassName?: string;
  cancelLabel: string;
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  submitLabel: string;
  pendingLabel?: string;
  showSavedMessage?: boolean;
  clearOnSuccess?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const [saved, setSaved] = useState("");

  function close(discardEdits: boolean) {
    const el = ref.current;
    if (!el) return;
    if (discardEdits) el.querySelector("form")?.reset();
    el.open = false;
    el.querySelector("summary")?.focus();
  }

  return (
    <div>
      <details
        ref={ref}
        className={className}
        onToggle={(event) => {
          if ((event.currentTarget as HTMLDetailsElement).open) setSaved("");
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && ref.current?.open) {
            event.preventDefault();
            close(true);
          }
        }}
      >
        <summary className={`min-h-11 lg:min-h-10 ${summaryClassName}`} aria-label={summaryLabel} title={summaryLabel}>
          {summary}
        </summary>
        <ActionForm
          action={action}
          submitLabel={submitLabel}
          pendingLabel={pendingLabel}
          className={formClassName}
          onSuccess={(message) => {
            close(clearOnSuccess);
            if (showSavedMessage && message) setSaved(message);
          }}
          secondary={
            <button type="button" className={btnGhost} onClick={() => close(true)}>
              {cancelLabel}
            </button>
          }
        >
          {children}
        </ActionForm>
      </details>
      {saved && (
        <p role="status" className="mt-2 rounded-lg bg-success-soft px-3 py-2 text-sm text-success">
          {saved}
        </p>
      )}
    </div>
  );
}
