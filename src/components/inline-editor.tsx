"use client";

import { useRef, type ReactNode } from "react";
import { ActionForm } from "@/components/action-form";
import { btnGhost } from "@/components/ui";
import type { ActionState } from "@/lib/form";

/**
 * An edit form that opens in place (a <details>) and can be left again: a Cancel button and the Esc
 * key close it and bring back the saved values; a successful save closes it too.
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
  children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);

  function close(discardEdits: boolean) {
    const el = ref.current;
    if (!el) return;
    if (discardEdits) el.querySelector("form")?.reset();
    el.open = false;
    el.querySelector("summary")?.focus();
  }

  return (
    <details
      ref={ref}
      className={className}
      onKeyDown={(event) => {
        if (event.key === "Escape" && ref.current?.open) {
          event.preventDefault();
          close(true);
        }
      }}
    >
      <summary className={summaryClassName} aria-label={summaryLabel} title={summaryLabel}>
        {summary}
      </summary>
      <ActionForm
        action={action}
        submitLabel={submitLabel}
        pendingLabel={pendingLabel}
        className={formClassName}
        onSuccess={() => close(false)}
        secondary={
          <button type="button" className={btnGhost} onClick={() => close(true)}>
            {cancelLabel}
          </button>
        }
      >
        {children}
      </ActionForm>
    </details>
  );
}
