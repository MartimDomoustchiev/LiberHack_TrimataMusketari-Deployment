"use client";

import { useRef, useState } from "react";
import { input, label, hint } from "@/components/ui";
import "@/styles/auth.css";

/** Dream-career input with one-tap suggestions. Text comes from the server dictionary. */
export function DreamPicker({
  text,
  defaultValue = "",
}: {
  text: { label: string; placeholder: string; ideas: string[]; hint: string; suggestions: string };
  defaultValue?: string;
}) {
  const [value, setValue] = useState(defaultValue);
  const field = useRef<HTMLInputElement>(null);

  /** A suggestion fills the field: the field gives one small pulse so the eye follows the text to it. */
  function pick(idea: string) {
    setValue(idea);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      field.current?.animate(
        [{ transform: "scale(1)" }, { transform: "scale(1.015)", offset: 0.4 }, { transform: "scale(1)" }],
        { duration: 260, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" },
      );
    }
  }
  return (
    <div>
      <label htmlFor="dream" className={label}>{text.label}</label>
      <input
        ref={field}
        id="dream"
        name="dream"
        required
        maxLength={120}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={text.placeholder}
        className={`${input} text-base`}
      />
      <div className="chip-spring stagger mt-2.5 flex flex-wrap gap-2" role="group" aria-label={text.suggestions}>
        {text.ideas.map((idea) => (
          <button
            type="button"
            key={idea}
            onClick={() => pick(idea)}
            aria-pressed={value === idea}
            className={`rounded-full border px-3 py-1 text-xs font-bold transition active:scale-95 ${
              value === idea ? "border-brand bg-brand text-brand-fg" : "border-border bg-surface text-heading hover:border-brand hover:text-brand"
            }`}
          >
            {idea}
          </button>
        ))}
      </div>
      <p className={hint}>{text.hint}</p>
    </div>
  );
}
