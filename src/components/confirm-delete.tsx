"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { Trash } from "lucide-react";
import { iconBtn } from "@/components/ui";

function ConfirmButton({ label, block }: { label: string; block?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      autoFocus
      disabled={pending}
      className={
        block
          ? "inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-danger px-5 text-sm font-bold text-surface ring-4 ring-danger/30 disabled:opacity-60"
          : "inline-flex min-h-11 items-center rounded-full bg-danger px-3 text-xs font-bold text-white disabled:opacity-60 lg:min-h-10"
      }
    >
      {label}
    </button>
  );
}

/**
 * Delete (or withdraw) button that asks once more ("Yes, delete") before it does anything.
 * Shows a trash icon, or a small text button when `text` is given.
 */
export function ConfirmDelete({
  action,
  label,
  confirmLabel,
  text,
  block = false,
}: {
  action: () => Promise<void>;
  label: string;
  confirmLabel: string;
  text?: string;
  /** A wide, fully red rectangle (for deleting an account) instead of the small button. */
  block?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 5000);
    return () => clearTimeout(id);
  }, [armed]);

  return (
    // (no reset on blur: Safari doesn't focus tapped buttons, so it would cancel the confirmation)
    <form action={action}>
      {armed ? (
        <ConfirmButton label={confirmLabel} block={block} />
      ) : text ? (
        <button
          type="button"
          onClick={() => setArmed(true)}
          className={
            block
              ? "inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-danger px-5 text-sm font-bold text-surface transition hover:brightness-110 active:scale-[.98]"
              : "inline-flex min-h-11 items-center rounded-full border border-border px-3.5 text-xs font-bold text-muted transition hover:border-danger hover:text-danger lg:min-h-10"
          }
        >
          {text}
        </button>
      ) : (
        <button type="button" onClick={() => setArmed(true)} className={`${iconBtn} hover:text-danger`} aria-label={label} title={label}>
          <Trash size={16} aria-hidden="true" />
        </button>
      )}
    </form>
  );
}
