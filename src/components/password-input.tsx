"use client";

import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { input } from "@/components/ui";
import { passwordStrength, type StrengthLevel } from "@/lib/password";

export type StrengthLabels = { label: string; weak: string; fair: string; good: string; strong: string };

/** Red for weak, yellow for fair, green for good and strong. */
const BAR: Record<StrengthLevel, string> = { weak: "bg-danger", fair: "bg-sun", good: "bg-success", strong: "bg-success" };
const TEXT: Record<StrengthLevel, string> = { weak: "text-danger", fair: "text-sun-ink", good: "text-success", strong: "text-success" };

/**
 * Password field with a show/hide button. The button is type="button" so it never submits the form,
 * and its name stays the same while aria-pressed carries the state. With `strength`, a meter under the
 * field shows how strong the password being typed is (the same rule the server enforces).
 */
export function PasswordInput({
  id,
  name,
  autoComplete,
  minLength,
  required = true,
  showLabel,
  strength,
}: {
  id: string;
  name: string;
  autoComplete: "current-password" | "new-password";
  minLength?: number;
  required?: boolean;
  showLabel: string;
  strength?: StrengthLabels;
}) {
  const [shown, setShown] = useState(false);
  const [value, setValue] = useState("");
  const meterId = useId();
  const s = passwordStrength(value);

  return (
    <div>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={shown ? "text" : "password"}
          autoComplete={autoComplete}
          minLength={minLength}
          required={required}
          onChange={strength ? (event) => setValue(event.target.value) : undefined}
          aria-describedby={strength && value ? meterId : undefined}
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
      {strength && value && (
        <div id={meterId} className="mt-2" aria-live="polite">
          <div className="flex gap-1" aria-hidden="true">
            {[1, 2, 3, 4].map((i) => (
              <span key={i} className={`h-1.5 flex-1 rounded-full transition ${s.score >= i || (s.score === 0 && i === 1) ? BAR[s.level] : "bg-border"}`} />
            ))}
          </div>
          <p className="mt-1 text-xs font-semibold text-muted">
            {strength.label}: <span className={`font-bold ${TEXT[s.level]}`}>{strength[s.level]}</span>
          </p>
        </div>
      )}
    </div>
  );
}
