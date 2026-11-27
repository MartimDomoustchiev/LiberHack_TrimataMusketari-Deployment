"use client";

import { useState } from "react";
import { input, label, hint } from "@/components/ui";

const IDEAS = ["Graphic designer", "Web developer", "Nurse", "Electrician", "Social media manager", "Chef", "Teacher", "Mechanic"];

/** Dream-career input with one-tap suggestions. */
export function DreamPicker({ defaultValue = "" }: { defaultValue?: string }) {
  const [value, setValue] = useState(defaultValue);
  return (
    <div>
      <label htmlFor="dream" className={label}>Your dream career</label>
      <input
        id="dream"
        name="dream"
        required
        maxLength={120}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Type any job, or tap one below"
        className={`${input} text-base`}
      />
      <div className="mt-2.5 flex flex-wrap gap-2" aria-label="Suggestions">
        {IDEAS.map((idea) => (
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
      <p className={hint}>You can change it later.</p>
    </div>
  );
}
