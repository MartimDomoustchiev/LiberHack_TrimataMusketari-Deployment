"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { addCompanyOwner } from "@/app/actions/companies";
import { ActionForm } from "@/components/action-form";
import { btn, input, label, textLink } from "@/components/ui";
import "@/styles/jobs.css";

/** An owner code is letters and digits; the box shows them in groups of four ("AB12 CD34") and keeps at most 20. */
const MAX_RAW = 20;
const clean = (value: string) => value.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, MAX_RAW);
const chunk = (raw: string) => raw.match(/.{1,4}/g) ?? [];

/**
 * One button at a time: "Add owner" opens the owner code box, and that box's own button adds the owner. The first button
 * is gone while the box is open; "Cancel" is a text link.
 *
 * The box groups the code in fours as the person types or pastes it. What is sent is the plain code without spaces
 * (a hidden field named "code"); the visible box has no name, so nothing else reaches the server.
 */
export function AddOwner({ companyId, addLabel, codeLabel, savingLabel, cancelLabel }: {
  companyId: string;
  addLabel: string;
  codeLabel: string;
  savingLabel: string;
  cancelLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const [raw, setRaw] = useState("");
  const field = useRef<HTMLInputElement>(null);
  // where the caret goes after the text was regrouped: counted in letters and digits, so adding a space never moves it
  const caret = useRef<number | null>(null);
  const groups = chunk(raw);

  useLayoutEffect(() => {
    const el = field.current;
    if (!el || caret.current === null) return;
    let seen = 0;
    let pos = 0;
    while (pos < el.value.length && seen < caret.current) {
      if (el.value[pos] !== " ") seen++;
      pos++;
    }
    el.setSelectionRange(pos, pos);
    caret.current = null;
  }, [raw]);

  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} className={btn}>{addLabel}</button>;
  }
  return (
    <div className="jb-open space-y-3">
      <ActionForm action={addCompanyOwner} submitLabel={addLabel} pendingLabel={savingLabel} onSuccess={() => { setOpen(false); setRaw(""); }} className="space-y-3">
        <input type="hidden" name="id" value={companyId} />
        <input type="hidden" name="code" value={raw} />
        <div>
          <label htmlFor="code" className={label}>{codeLabel}</label>
          <input
            ref={field}
            id="code"
            required
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            autoFocus
            inputMode="text"
            value={chunk(raw).join(" ")}
            maxLength={MAX_RAW + 4}
            onChange={(e) => {
              const el = e.target;
              const before = clean(el.value.slice(0, el.selectionStart ?? el.value.length));
              caret.current = before.length;
              setRaw(clean(el.value));
            }}
            className={`${input} jb-code`}
          />
          {/* the groups as small chips: a group turns green with a tick when it is complete */}
          <div className="jb-chunks" aria-hidden="true">
            {groups.map((g, i) => (
              <span key={i} className="jb-chunk" data-full={g.length === 4}>
                {g}
                {g.length === 4 && <Check size={12} strokeWidth={3.5} />}
              </span>
            ))}
          </div>
        </div>
      </ActionForm>
      <button type="button" onClick={() => setOpen(false)} className={textLink}>{cancelLabel}</button>
    </div>
  );
}
