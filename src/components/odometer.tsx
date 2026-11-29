"use client";

import { useEffect, useState } from "react";

/**
 * A whole number whose digits roll to their value: each digit is its own column (fixed width, tabular figures), only the
 * digits that change move, the right-most first, 40ms apart, about 500ms each with a small overshoot. It rolls from 0 on
 * the first render and up or down whenever `value` changes. The real number stays in the text for screen readers.
 */
export function Odometer({ value, className = "" }: { value: number; className?: string }) {
  const text = String(Math.max(0, Math.trunc(value)));
  const [shown, setShown] = useState(() => "0".repeat(text.length));
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(text));
    return () => cancelAnimationFrame(frame);
  }, [text]);
  // a longer number gets the columns it needs; a shorter one drops the extra columns at the front
  const digits = text.split("");
  const from = shown.padStart(digits.length, "0");
  return (
    <span className={`inline-flex tabular-nums ${className}`} role="img" aria-label={text}>
      {digits.map((digit, i) => {
        const target = Number(digit);
        const now = Number(from[i]);
        const fromRight = digits.length - 1 - i;
        return (
          <span key={i} aria-hidden="true" className="relative inline-block h-[1em] w-[0.62em] overflow-hidden leading-none">
            <span
              className="absolute inset-x-0 top-0 flex flex-col"
              style={{
                transform: `translateY(-${(shown === text ? target : now) * 10}%)`,
                transition: "transform 520ms var(--ease-spring)",
                transitionDelay: `${fromRight * 40}ms`,
              }}
            >
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                <span key={d} className="block h-[1em] leading-none">{d}</span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
