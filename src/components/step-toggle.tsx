"use client";

import { useOptimistic } from "react";
import { useFormStatus } from "react-dom";
import { Check } from "lucide-react";
import { toggleStep } from "@/app/actions/path";

function Button({ done, isNext, index, label }: { done: boolean; isNext: boolean; index: number; label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      // while the save runs the button is off, so a second click can't undo the first
      disabled={pending}
      aria-label={label}
      title={label}
      className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold shadow-card transition hover:scale-105 disabled:cursor-wait disabled:hover:scale-100 ${
        done
          ? "bg-lagoon text-lagoon-fg"
          : isNext
            ? "animate-soft-pulse bg-brand text-brand-fg"
            : "border-2 border-border bg-surface text-muted hover:border-brand hover:text-brand"
      }`}
    >
      {done ? <Check size={18} strokeWidth={3} /> : index + 1}
    </button>
  );
}

/** The round "mark done" button of a path step. It changes at once; the save follows in the background. */
export function StepToggle({
  stepId,
  done,
  isNext,
  index,
  markDoneLabel,
  markNotDoneLabel,
}: {
  stepId: string;
  done: boolean;
  isNext: boolean;
  index: number;
  markDoneLabel: string;
  markNotDoneLabel: string;
}) {
  const [shownDone, setShownDone] = useOptimistic(done);
  return (
    <form
      className="relative z-10"
      action={async () => {
        const next = !shownDone;
        setShownDone(next);
        await toggleStep(stepId, next);
      }}
    >
      <Button done={shownDone} isNext={isNext} index={index} label={shownDone ? markNotDoneLabel : markDoneLabel} />
    </form>
  );
}
