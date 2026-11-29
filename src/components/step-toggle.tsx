"use client";

import { useOptimistic, useState } from "react";
import { useFormStatus } from "react-dom";
import { Check } from "lucide-react";
import { toggleStep } from "@/app/actions/path";
import "@/styles/career.css";

function Button({ done, isNext, index, label, pop }: { done: boolean; isNext: boolean; index: number; label: string; pop: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      // while the save runs the button is off, so a second click can't undo the first
      disabled={pending}
      aria-label={label}
      title={label}
      className={`relative flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold shadow-card transition hover:scale-105 active:scale-90 motion-reduce:active:scale-100 disabled:cursor-wait disabled:hover:scale-100 ${
        done
          ? "bg-lagoon text-lagoon-fg"
          : isNext
            ? "animate-soft-pulse bg-brand text-brand-fg"
            : "border-2 border-border bg-surface text-muted hover:border-brand hover:text-brand"
      }`}
    >
      {/* marking a step done: the check pops in and one ring spreads out of it (secondary, quieter than the check) */}
      {done && pop && <span aria-hidden="true" className="cr-ripple" />}
      {done ? <Check size={18} strokeWidth={3} className={pop ? "tick-pop" : ""} /> : index + 1}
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
  // the pop plays only when the person marks a step done now, not for steps that were already done
  const [pop, setPop] = useState(false);
  return (
    <form
      className="relative z-10"
      action={async () => {
        const next = !shownDone;
        setPop(next);
        setShownDone(next);
        await toggleStep(stepId, next);
      }}
    >
      <Button done={shownDone} isNext={isNext} index={index} label={shownDone ? markNotDoneLabel : markDoneLabel} pop={pop} />
    </form>
  );
}
