"use client";

import { startTransition, useActionState, useEffect, useId, useRef, type ButtonHTMLAttributes, type FormEvent, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { btn } from "@/components/ui";
import type { ActionState } from "@/lib/form";

type SubmitButtonProps = { children: ReactNode; pendingLabel?: string; className?: string } & Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "type" | "children" | "className"
>;

/**
 * Submit button for plain server-action forms: disabled while the action runs, so it can't be sent
 * twice, and it looks busy meanwhile. Other button props (aria-label, title, disabled...) pass through.
 */
export function SubmitButton({ children, pendingLabel, className = btn, ...rest }: SubmitButtonProps) {
  const { pending } = useFormStatus();
  return (
    <button
      {...rest}
      type="submit"
      disabled={pending || rest.disabled}
      aria-busy={pending}
      className={`${className} aria-busy:cursor-wait aria-busy:opacity-60`}
    >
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
 *
 * Optional: `disabled` + `note` (a reason shown next to a disabled button), `secondary` (a second
 * control beside the submit button, e.g. Cancel), `onSuccess` (runs once after each successful save),
 * `successExtra` (extra content after the success message, e.g. a link to the next step).
 */
export function ActionForm({
  action,
  children,
  submitLabel,
  pendingLabel,
  className = "space-y-4",
  resetOnSuccess = false,
  disabled = false,
  note,
  secondary,
  onSuccess,
  successExtra,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  children: ReactNode;
  submitLabel: string;
  pendingLabel?: string;
  className?: string;
  resetOnSuccess?: boolean;
  disabled?: boolean;
  note?: ReactNode;
  secondary?: ReactNode;
  onSuccess?: (message?: string) => void;
  successExtra?: ReactNode;
}) {
  const noteId = useId();
  const [state, formAction, pending] = useActionState(async (prev: ActionState, fd: FormData) => {
    const result = await action(prev, fd);
    // each success of a form that empties itself bumps `resets`: that is the form's key, so it remounts once,
    // and a later error keeps the same key (the form is NOT remounted, so what the person typed stays)
    return result ? { ...result, nonce: Date.now(), resets: (prev?.resets ?? 0) + (result.ok && resetOnSuccess ? 1 : 0) } : result;
  }, undefined as ActionState);

  const onSuccessRef = useRef(onSuccess);
  const messageRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    onSuccessRef.current = onSuccess;
    messageRef.current = state?.message;
  });
  const nonce = state?.ok ? state.nonce : undefined;
  useEffect(() => {
    if (nonce) onSuccessRef.current?.(messageRef.current);
  }, [nonce]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const fd = new FormData(event.currentTarget, submitter instanceof HTMLButtonElement || submitter instanceof HTMLInputElement ? submitter : null);
    startTransition(() => formAction(fd));
  }

  return (
    // method="post": if the page is submitted before it has loaded, nothing (a password!) ends up in the address
    <form onSubmit={onSubmit} method="post" className={className} key={`form-${state?.resets ?? 0}`}>
      {children}
      <FormMessage state={state} />
      {state?.ok && successExtra}
      {note && disabled && (
        <div id={noteId} className="text-sm text-muted">
          {note}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={pending || disabled}
          aria-busy={pending}
          aria-describedby={note && disabled ? noteId : undefined}
          className={`${btn} aria-busy:cursor-wait aria-busy:opacity-60`}
        >
          {pending ? (pendingLabel ?? "…") : submitLabel}
        </button>
        {secondary}
      </div>
    </form>
  );
}
