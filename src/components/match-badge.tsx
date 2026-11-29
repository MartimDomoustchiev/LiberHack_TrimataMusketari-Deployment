import { Odometer } from "@/components/odometer";
import "@/styles/jobs.css";

/**
 * The "85% match" pill with a small ring that fills and a number that rolls up to its value. `text` is the finished
 * sentence from the dictionary; its first number is the one that rolls, so any language works.
 */
export function MatchBadge({ pct, text, className = "" }: { pct: number; text: string; className?: string }) {
  const tone = pct >= 70 ? "bg-success-soft text-success" : pct >= 40 ? "bg-sun-soft text-sun-ink" : "bg-night-soft text-night-ink";
  const found = /\d+/.exec(text);
  const before = found ? text.slice(0, found.index) : text;
  const after = found ? text.slice(found.index + found[0].length) : "";
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full font-bold ${tone} ${className}`}>
      <svg viewBox="0 0 20 20" aria-hidden="true" className="jb-ring" style={{ "--pct": Math.max(0, Math.min(100, pct)) } as React.CSSProperties}>
        <circle className="jb-track" cx="10" cy="10" r="8" pathLength={100} />
        <circle className="jb-fill" cx="10" cy="10" r="8" pathLength={100} />
      </svg>
      <span className="inline-flex items-center">
        {before}
        {found ? <Odometer value={Number(found[0])} /> : null}
        {after}
      </span>
    </span>
  );
}
