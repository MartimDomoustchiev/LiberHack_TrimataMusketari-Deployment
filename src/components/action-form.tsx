"use client";

import { useActionState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { btn } from "@/components/ui";
import type { ActionState } from "@/lib/form";

export function SubmitButton({ children, pendingLabel = "Working…", className = btn }: { children: ReactNode; pendingLabel?: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? pendingLabel : children}
    </button>
  );
}

export function FormMessage({ state }: { state: ActionState }) {
  if (!state) return null;
  if (state.error) {
    return (
      <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
        {state.error}
      </p>
    );
  }
  if (state.ok && state.message) {
    return (
      <p role="status" className="rounded-lg bg-success-soft px-3 py-2 text-sm text-success">
        {state.message}
      </p>
    );
  }
  return null;
}

/** Wraps a server action with pending state and an inline error/success message. */
export function ActionForm({
  action,
  children,
  submitLabel,
  pendingLabel,
  className = "space-y-4",
  resetOnSuccess = false,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  children: ReactNode;
  submitLabel: string;
  pendingLabel?: string;
  className?: string;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction] = useActionState(async (prev: ActionState, fd: FormData) => {
    const result = await action(prev, fd);
    return result ? { ...result, nonce: Date.now() } : result;
  }, undefined as ActionState);

  return (
    <form
      action={formAction}
      className={className}
      key={resetOnSuccess && state?.ok ? `reset-${state.nonce}` : "form"}
    >
      {children}
      <FormMessage state={state} />
      <SubmitButton pendingLabel={pendingLabel}>{submitLabel}</SubmitButton>
    </form>
  );
}
