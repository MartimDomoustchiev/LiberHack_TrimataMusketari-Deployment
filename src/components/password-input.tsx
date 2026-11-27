"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { input } from "@/components/ui";

/**
 * Password field with a show/hide button. The button is type="button" so it never submits the form,
 * and its name stays the same while aria-pressed carries the state.
 */
export function PasswordInput({
  id,
  name,
  autoComplete,
  minLength,
  required = true,
  showLabel,
}: {
  id: string;
  name: string;
  autoComplete: "current-password" | "new-password";
  minLength?: number;
  required?: boolean;
  showLabel: string;
}) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={shown ? "text" : "password"}
        autoComplete={autoComplete}
        minLength={minLength}
        required={required}
        className={`${input} pr-12`}
      />
      <button
        type="button"
        aria-pressed={shown}
        aria-label={showLabel}
        aria-controls={id}
        onClick={() => setShown((v) => !v)}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-2xl text-muted transition hover:text-heading"
      >
        {shown ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </div>
  );
}
