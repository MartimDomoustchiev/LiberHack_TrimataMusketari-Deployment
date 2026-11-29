"use client";

import { useActionState } from "react";
import { unclaimCertificate } from "@/app/actions/career-certificates";
import { FormMessage, SubmitButton } from "@/components/action-form";
import type { ActionState } from "@/lib/form";

/**
 * "Remove" for a certificate the person added with "I have it", so a mis-click can be undone. A small quiet button next
 * to the name; the server action checks the id against the catalog and only ever touches the signed-in user's own evidence.
 * Plain form `action` (nothing to keep if it fails: there is only a hidden id).
 */
export function CertificateRemoveForm({ id, name, label, pendingLabel, ariaLabel }: { id: string; name: string; label: string; pendingLabel: string; ariaLabel: string }) {
  const [state, formAction] = useActionState<ActionState, FormData>(unclaimCertificate, undefined);
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-x-3 gap-y-1" data-certificate={id}>
      <span className="text-sm text-foreground">{name}</span>
      <input type="hidden" name="certificate_id" value={id} />
      <SubmitButton
        pendingLabel={pendingLabel}
        aria-label={ariaLabel}
        className="inline-flex min-h-9 items-center rounded-full border border-border bg-surface px-3 text-xs font-bold text-heading transition active:scale-95 hover:border-heading/40 hover:bg-surface-2 disabled:opacity-50"
      >
        {label}
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
