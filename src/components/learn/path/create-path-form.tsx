"use client";

import { useActionState, useState } from "react";
import { ChevronDown } from "lucide-react";
import { createLearningPath } from "@/app/actions/learn";
import { FormMessage, SubmitButton } from "@/components/action-form";
import { Card, input, label } from "@/components/ui";
import type { learnPathEn } from "@/lib/i18n/learn-path";

/**
 * Create the v3 learning path, or replace it (then folded under "change my dream job", with a warning).
 * `bare`: only the form, for the empty "Моят път" screen, where it sits in the fox's card.
 */
export function CreatePathForm({ copy, existingDream, initialDream, bare = false, submitLabel }: {
  copy: typeof learnPathEn.create;
  existingDream: string | null;
  /** Fills the box without the "replace my path" warning (an old path without lessons). */
  initialDream?: string;
  bare?: boolean;
  submitLabel?: string;
}) {
  const [state, formAction, pending] = useActionState(createLearningPath, undefined);
  const [dream, setDream] = useState(existingDream ?? initialDream ?? "");
  const replacing = existingDream !== null;

  const form = (
    <form action={formAction} className="space-y-4">
      <div>
        <label htmlFor="learning-path-dream" className={label}>{copy.dream}</label>
        <input id="learning-path-dream" name="dream" className={input} value={dream} onChange={(event) => setDream(event.target.value)}
          required minLength={3} maxLength={120} readOnly={pending} />
      </div>
      <FormMessage state={state} />
      <div>
        <SubmitButton pendingLabel={copy.pending} aria-describedby={replacing ? "replace-learning-path-warning" : undefined}>
          {replacing ? copy.replace : submitLabel ?? copy.title}
        </SubmitButton>
        <p role="status" className="text-sm text-muted not-empty:mt-2">{pending ? copy.pendingNote : ""}</p>
      </div>
    </form>
  );

  if (bare) return <div id="create-learning-path" className="w-full max-w-sm scroll-mt-24 text-left">{form}</div>;

  return (
    <section id="create-learning-path" aria-label={copy.title} className="scroll-mt-24">
      <Card>
        {replacing ? (
          <details className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-2 font-bold text-heading [&::-webkit-details-marker]:hidden">
              {replacing ? copy.change : copy.title}
              <ChevronDown size={18} className="shrink-0 group-open:rotate-180" aria-hidden="true" />
            </summary>
            <p id="replace-learning-path-warning" className="my-3 rounded-xl bg-sun-soft px-3 py-2.5 text-sm text-sun-ink">{copy.warning}</p>
            {form}
          </details>
        ) : (
          <>
            <h2 className="mb-4 text-lg font-bold">{copy.title}</h2>
            {form}
          </>
        )}
      </Card>
    </section>
  );
}
