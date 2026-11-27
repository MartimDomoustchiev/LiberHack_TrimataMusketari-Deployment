"use client";

import { useState } from "react";
import { input, label, hint } from "@/components/ui";

/** Dream-career input with one-tap suggestions. Text comes from the server dictionary. */
export function DreamPicker({
  text,
  defaultValue = "",
}: {
  text: { label: string; placeholder: string; ideas: string[]; hint: string; suggestions: string };
  defaultValue?: string;
}) {
  const [value, setValue] = useState(defaultValue);
  return (
    <div>
      <label htmlFor="dream" className={label}>{text.label}</label>
      <input
        id="dream"
        name="dream"
        required
        maxLength={120}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={text.placeholder}
        className={`${input} text-base`}
      />
      <div className="mt-2.5 flex flex-wrap gap-2" role="group" aria-label={text.suggestions}>
        {text.ideas.map((idea) => (
          <button
            type="button"
            key={idea}
            onClick={() => setValue(idea)}
            aria-pressed={value === idea}
            className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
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
