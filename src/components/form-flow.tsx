"use client";

import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import "@/styles/jobs.css";

const REQUIRED = "[data-field] :is(input, select, textarea)[required]";

/**
 * Wraps a form's fields and gives them live feedback without touching how the form is sent:
 * - a stepper on a rail at the top (`steps` = how many required fields; its space is kept from the start): one dot per required field, filled (with a small pop) as each one becomes valid;
 * - a tick next to the label of a required field once it is valid, and a red border only after the person has left
 *   the field with something wrong in it (never while typing for the first time); it clears the moment it is fixed;
 * - a length bar under a text area that has a minimum length (`[data-field]` + `.jb-meter` inside it).
 * Fields opt in with `data-field` on their wrapper. The browser's own validation still runs on submit.
 */
export function FormFlow({ steps, children, className = "" }: { steps: number; children: ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState<boolean[]>(() => Array.from({ length: steps }, () => false));

  const check = useCallback((touched?: Element | null) => {
    const el = root.current;
    if (!el) return;
    const fields = Array.from(el.querySelectorAll<HTMLInputElement>(REQUIRED));
    const next = fields.map((f) => f.checkValidity() && f.value.trim() !== "");
    setDone((prev) => (prev.length === next.length && prev.every((v, i) => v === next[i]) ? prev : next));
    fields.forEach((f, i) => {
      const wrap = f.closest<HTMLElement>("[data-field]");
      if (!wrap) return;
      if (touched === f) f.dataset.touched = "true";
      wrap.dataset.state = next[i] ? "valid" : f.dataset.touched ? "invalid" : "idle";
    });
    // length bars: fill up to the minimum, then turn green
    el.querySelectorAll<HTMLElement>("[data-field] .jb-meter").forEach((meter) => {
      const field = meter.closest("[data-field]")?.querySelector<HTMLTextAreaElement>("textarea[minlength]");
      const bar = meter.firstElementChild as HTMLElement | null;
      if (!field || !bar) return;
      const min = Number(field.getAttribute("minlength")) || 1;
      bar.style.setProperty("--p", String(Math.min(1, field.value.length / min)));
      meter.dataset.state = field.value.length >= min ? "valid" : "idle";
    });
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  return (
    <div
      ref={root}
      className={className}
      onInput={() => check()}
      onChange={() => check()}
      onBlur={(e) => check(e.target as Element)}
    >
      {steps > 0 && (
        <div className="jb-steps" aria-hidden="true">
          {done.map((ok, i) => (
            <Fragment key={i}>
              {i > 0 && <span className="jb-rail" data-done={done[i - 1]}><span /></span>}
              <span className="jb-step" data-done={ok}><Check size={13} strokeWidth={3.5} /></span>
            </Fragment>
          ))}
        </div>
      )}
      {children}
    </div>
  );
}
