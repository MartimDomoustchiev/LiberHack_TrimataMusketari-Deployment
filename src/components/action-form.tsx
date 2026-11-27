"use client";

import { startTransition, useActionState, type FormEvent, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { btn } from "@/components/ui";
import type { ActionState } from "@/lib/form";

/** Submit button for plain server-action forms: disabled while the action runs, so it can't be sent twice. */
export function SubmitButton({ children, pendingLabel, className = btn }: { children: ReactNode; pendingLabel?: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending} className={className}>
      {pending && pendingLabel ? pendingLabel : children}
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

/**
 * Wraps a server action with pending state and an inline error/success message.
 * Submits through onSubmit (not the form `action` prop) so React does not clear what the
 * person typed when the server returns an error.
 */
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
  const [state, formAction, pending] = useActionState(async (prev: ActionState, fd: FormData) => {
    const result = await action(prev, fd);
    return result ? { ...result, nonce: Date.now() } : result;
  }, undefined as ActionState);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const fd = new FormData(event.currentTarget, submitter instanceof HTMLButtonElement || submitter instanceof HTMLInputElement ? submitter : null);
    startTransition(() => formAction(fd));
  }

  return (
    <form
      onSubmit={onSubmit}
      className={className}
      key={resetOnSuccess && state?.ok ? `reset-${state.nonce}` : "form"}
    >
      {children}
      <FormMessage state={state} />
      <button type="submit" disabled={pending} aria-busy={pending} className={btn}>
        {pending ? (pendingLabel ?? "…") : submitLabel}
      </button>
    </form>
  );
}
