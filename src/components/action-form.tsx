"use client";

import { startTransition, useActionState, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type FormEvent, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Check } from "lucide-react";
import { MorphButton } from "@/components/morph-button";
import { btn } from "@/components/ui";
import type { ActionState } from "@/lib/form";
import "@/styles/auth.css";

type SubmitButtonProps = { children: ReactNode; pendingLabel?: string; className?: string } & Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "type" | "children" | "className"
>;

/**
 * Submit button for plain server-action forms: disabled while the action runs, so it can't be sent
 * twice, and it looks busy meanwhile. Other button props (aria-label, title, disabled...) pass through.
 * A button that uses the standard `btn` look also morphs into a round spinner while it works.
 */
export function SubmitButton({ children, pendingLabel, className = btn, ...rest }: SubmitButtonProps) {
  const { pending } = useFormStatus();
  const ref = useRef<HTMLButtonElement>(null);
  // A form that posts to a route (no server action) never reports `pending`: its submit event is the signal instead.
  // It is checked one tick later, because a server-action form calls preventDefault and is covered by `pending`.
  const [posting, setPosting] = useState(false);
  const morph = className.startsWith(btn);
  useEffect(() => {
    const form = ref.current?.form;
    if (!morph || !form) return;
    const onSubmit = (event: Event) => {
      setTimeout(() => {
        if (!event.defaultPrevented) setPosting(true);
      }, 0);
    };
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) setPosting(false); // back button restores the page from memory
    };
    form.addEventListener("submit", onSubmit);
    window.addEventListener("pageshow", onShow);
    return () => {
      form.removeEventListener("submit", onSubmit);
      window.removeEventListener("pageshow", onShow);
    };
  }, [morph]);
  if (morph) {
    const busy = pending || posting;
    return (
      <MorphButton {...rest} ref={ref} state={busy ? "busy" : "idle"} pendingLabel={pendingLabel} disabled={busy || rest.disabled} className={className}>
        {children}
      </MorphButton>
    );
  }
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
      // keyed by the submit number: a second wrong attempt shakes again
      <p key={state.nonce} role="alert" className="fm fm-error rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
        {state.error}
      </p>
    );
  }
  if (state.ok && state.message) {
    return (
      <p key={state.nonce} role="status" className="fm rounded-lg bg-success-soft px-3 py-2 text-sm text-success">
        <Check size={14} strokeWidth={3} aria-hidden="true" className="fm-tick mr-1.5 inline align-[-2px]" />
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
  // after a successful save the button shows a check for a moment (set from the action itself, not from an effect)
  const [done, setDone] = useState(false);
  const doneTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(doneTimer.current), []);
  const [state, formAction, pending] = useActionState(async (prev: ActionState, fd: FormData) => {
    const result = await action(prev, fd);
    clearTimeout(doneTimer.current);
    setDone(!!result?.ok);
    if (result?.ok) doneTimer.current = setTimeout(() => setDone(false), 1500);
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
        <MorphButton
          state={pending ? "busy" : done ? "done" : "idle"}
          disabled={pending || disabled}
          aria-describedby={note && disabled ? noteId : undefined}
          pendingLabel={pendingLabel ?? "…"}
          className={btn}
        >
          {submitLabel}
        </MorphButton>
        {secondary}
      </div>
    </form>
  );
}
