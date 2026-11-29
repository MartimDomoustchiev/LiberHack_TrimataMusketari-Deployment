"use client";

import { useId, useState } from "react";
import { Check, Eye, EyeOff } from "lucide-react";
import { input } from "@/components/ui";
import { passwordStrength, MIN_PASSWORD_LENGTH, type StrengthLevel } from "@/lib/password";
import "@/styles/auth.css";

export type StrengthLabels = { label: string; weak: string; fair: string; good: string; strong: string };

/** Neutral while the person is still typing for the first time, red only for a weak password they have left behind. */
function tone(level: StrengthLevel, touched: boolean): string {
  if (level === "weak") return touched ? "var(--danger)" : "var(--muted)";
  if (level === "fair") return "var(--sun)";
  return "var(--success)";
}
const TEXT: Record<StrengthLevel, string> = { weak: "text-danger", fair: "text-sun-ink", good: "text-success", strong: "text-success" };

/** The rules as small badges (language-neutral glyphs): 8+ characters and the four kinds of characters (3 of 4 are needed). */
const RULES: { id: string; glyph: string; test: (pw: string) => boolean }[] = [
  { id: "len", glyph: "8+", test: (pw) => [...pw].length >= MIN_PASSWORD_LENGTH },
  { id: "lower", glyph: "a", test: (pw) => /\p{Ll}/u.test(pw) },
  { id: "upper", glyph: "A", test: (pw) => /\p{Lu}/u.test(pw) },
  { id: "digit", glyph: "1", test: (pw) => /\d/.test(pw) },
  { id: "symbol", glyph: "#", test: (pw) => /[^\p{L}\p{N}]/u.test(pw) },
];

/**
 * Password field with a show/hide button. The button is type="button" so it never submits the form,
 * and its name stays the same while aria-pressed carries the state. With `strength`, a meter under the
 * field shows how strong the password being typed is (the same rule the server enforces): the rule badges
 * tick off with a small spring pop as each is met, and the bar fills. Nothing turns red while the person is
 * still typing; a weak password only reads as an error once they leave the field.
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
  const [touched, setTouched] = useState(false);
  const meterId = useId();
  const s = passwordStrength(value);
  const fill = value ? Math.max(s.score, 1) / 4 : 0;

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
          onBlur={strength ? () => setTouched(true) : undefined}
          aria-describedby={strength && value ? meterId : undefined}
          className={`${input} pr-12`}
        />
        <button
          type="button"
          aria-pressed={shown}
          aria-label={showLabel}
          aria-controls={id}
          onClick={() => setShown((v) => !v)}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-2xl text-muted transition hover:text-heading active:scale-90"
        >
          <span className="pw-eye" aria-hidden="true">
            <Eye size={18} data-on={!shown} />
            <EyeOff size={18} data-on={shown} />
          </span>
        </button>
      </div>
      {strength && (
        // the space is reserved from the start, so the form below never jumps when the person begins to type
        <div className="mt-2.5">
          <div className="relative h-1.5 overflow-hidden rounded-full bg-border" aria-hidden="true">
            <span className="pw-fill absolute inset-0 rounded-full" style={{ transform: `scaleX(${fill})`, backgroundColor: tone(s.level, touched) }} />
            {[25, 50, 75].map((p) => (
              <span key={p} className="absolute inset-y-0 w-0.5 bg-surface" style={{ left: `${p}%` }} />
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5" aria-hidden="true">
            {RULES.map((r) => {
              const met = !!value && r.test(value);
              return (
                <span key={`${r.id}-${met}`} className="pw-rule" data-met={met}>
                  {met && <Check strokeWidth={3.5} />}
                  {r.glyph}
                </span>
              );
            })}
          </div>
          <div id={meterId} className="mt-1 min-h-4 text-xs font-semibold text-muted" aria-live="polite">
            {value && (
              <>
                {strength.label}: <span className={`font-bold ${s.level === "weak" && !touched ? "text-muted" : TEXT[s.level]}`}>{strength[s.level]}</span>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
