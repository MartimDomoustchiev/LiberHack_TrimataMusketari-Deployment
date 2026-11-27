"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { FormMessage } from "@/components/action-form";
import type { ActionState } from "@/lib/form";

/**
 * The "discoverable to employers" switch. It saves as soon as it is changed, so there is no Save button.
 * (It submits through onSubmit, like ActionForm, so the page does not reload and the box stays as set.)
 */
export function DiscoverableSwitch({
  action,
  defaultChecked,
  title,
  body,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  defaultChecked: boolean;
  title: string;
  body: string;
}) {
  const [state, formAction] = useActionState(action, undefined as ActionState);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(() => formAction(new FormData(event.currentTarget)));
  }

  return (
    <form onSubmit={onSubmit} method="post" className="space-y-3">
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border-2 border-border bg-surface-2 p-4 transition has-[:checked]:border-lagoon has-[:checked]:bg-lagoon-soft">
        <input
          type="checkbox"
          name="is_discoverable"
          defaultChecked={defaultChecked}
          onChange={(event) => event.currentTarget.form?.requestSubmit()}
          className="mt-1 h-5 w-5"
        />
        <span>
          <span className="block text-sm font-bold text-heading">{title}</span>
          <span className="block text-xs text-muted">{body}</span>
        </span>
      </label>
      <FormMessage state={state} />
    </form>
  );
}
