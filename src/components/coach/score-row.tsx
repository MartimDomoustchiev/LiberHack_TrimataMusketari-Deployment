"use client";

import { Odometer } from "@/components/odometer";
import { useAfter } from "@/components/learn/game/later";

/**
 * One skill's score: the number rolls up and its bar fills, one row after the other (`index` staggers them, 120ms apart).
 * The bar only moves with a transform, so nothing shifts; the plain "score / 100" text stays readable at once.
 */
export function ScoreRow({ skill, score, index }: { skill: string; score: number; index: number }) {
  const on = useAfter(250 + index * 120);
  const clamped = Math.max(0, Math.min(100, score));
  return (
    <div className="flex justify-between gap-4 py-2 text-sm">
      <dt className="min-w-0 flex-1 wrap-break-word">
        {skill}
        <span aria-hidden="true" className="mt-1.5 block h-2 overflow-hidden rounded-full bg-surface-2">
          <span
            className={`block h-full w-full rounded-full ${clamped >= 70 ? "bg-success" : "bg-sun"}`}
            style={{ transform: `translateX(${on ? clamped - 100 : -100}%)`, transition: "transform 700ms var(--ease-out)" }}
          />
        </span>
      </dt>
      <dd className="shrink-0 font-semibold tabular-nums">
        <span className="inline-flex"><Odometer value={on ? score : 0} /></span> / 100
      </dd>
    </div>
  );
}
