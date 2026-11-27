"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { Trash } from "lucide-react";
import { iconBtn } from "@/components/ui";

function ConfirmButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      autoFocus
      disabled={pending}
      className="inline-flex h-10 items-center rounded-full bg-danger px-3 text-xs font-bold text-white disabled:opacity-60 sm:h-9"
    >
      {label}
    </button>
  );
}

/** Delete button that asks once more ("Yes, delete") before it deletes anything. */
export function ConfirmDelete({ action, label, confirmLabel }: { action: () => Promise<void>; label: string; confirmLabel: string }) {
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
        <ConfirmButton label={confirmLabel} />
      ) : (
        <button type="button" onClick={() => setArmed(true)} className={`${iconBtn} hover:text-danger`} aria-label={label} title={label}>
          <Trash size={16} aria-hidden="true" />
        </button>
      )}
    </form>
  );
}
