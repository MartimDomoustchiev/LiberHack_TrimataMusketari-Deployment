"use client";

import { useRef, useState, type ReactNode } from "react";
import "@/styles/auth.css";

/**
 * A thin progress bar above the onboarding form that fills as each required field is filled in (visibility of status):
 * it is decoration only, the form still validates itself. The bar turns green when everything required is done.
 * The space for it is reserved, so the form never moves when it appears.
 */
export function OnboardingProgress({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [state, setState] = useState({ done: 0, total: 0 });

  function measure() {
    const fields = Array.from(root.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input[required], textarea[required]") ?? []);
    const done = fields.filter((el) => el.value.trim().length >= Math.max(1, el.minLength)).length;
    setState((prev) => (prev.done === done && prev.total === fields.length ? prev : { done, total: fields.length }));
  }
  // a suggestion chip fills the field in React state, which fires no input event: look again after the next paint
  const later = () => requestAnimationFrame(measure);

  const { done, total } = state;
  const complete = total > 0 && done === total;
  return (
    <div
      ref={(node) => {
        root.current = node;
        if (node && total === 0) queueMicrotask(measure); // first look, once the form is in the page
      }}
      onInput={later}
      onChange={later}
      onClick={later}
    >
      <div className="relative mb-5 h-1.5 overflow-hidden rounded-full bg-border" aria-hidden="true">
        {total > 0 && (
          <span
            className="ob-fill absolute inset-0 rounded-full"
            style={{ transform: `scaleX(${done / total})`, backgroundColor: complete ? "var(--success)" : "var(--brand)" }}
          />
        )}
        {total > 1 &&
          Array.from({ length: total - 1 }, (_, i) => (
            <span key={i} className="absolute inset-y-0 w-0.5 bg-surface" style={{ left: `${((i + 1) / total) * 100}%` }} />
          ))}
      </div>
      {children}
    </div>
  );
}
