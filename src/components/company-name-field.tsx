"use client";

import { useState } from "react";
import { CompanyLogo } from "@/components/listing-ui";
import { input, label } from "@/components/ui";
import { companyInitials } from "@/lib/listings";
import "@/styles/jobs.css";

/**
 * The company name box with its logo next to it: the initials and colour update as the name is typed, and the logo
 * settles each time they change. Same field as before (id and name "name").
 */
export function CompanyNameField({ labelText, defaultValue = "" }: { labelText: string; defaultValue?: string }) {
  const [name, setName] = useState(defaultValue);
  const shown = name.trim();
  return (
    <div data-field data-state={shown ? "valid" : "idle"}>
      <label htmlFor="name" className={label}>{labelText}</label>
      <div className="flex items-center gap-3">
        {/* the space is always kept, so the box does not move when the first letter arrives */}
        <span className="inline-flex size-[52px] shrink-0 items-center justify-center rounded-xl border border-dashed border-border bg-surface-2">
          {shown && <span key={companyInitials(shown)} className="inline-flex"><CompanyLogo name={shown} size={52} /></span>}
        </span>
        <input id="name" name="name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className={input} />
      </div>
    </div>
  );
}
