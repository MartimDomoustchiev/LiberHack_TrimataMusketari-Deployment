import type { CSSProperties } from "react";
import { Check } from "lucide-react";
import { Odometer } from "@/components/odometer";
import "@/styles/career.css";
import type { Compat } from "@/lib/contracts";
import { compatBg, compatEn } from "@/lib/i18n/career/compat";
import type { Lang } from "@/lib/i18n/dictionaries";

/** The localized text for the compatibility bar. */
export type CompatBarLabels = {
  title: string;
  strengths: string;
  gaps: string;
  /** "+12% since you started" */
  sinceStart: (percent: number) => string;
  noStrengths: string;
  /** shown instead of the gap list when nothing is missing; omitted when not given */
  noGaps?: string;
};

const clampPercent = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0);

/**
 * The compatibility with a job: the big %, "+N% since you started", the strengths (top 3) and the top gaps
 * (3 by default). Shown for each recommended career, on `/path` (the target job) and on every job card and job page.
 *
 * A server-safe component without hooks. It renders NOTHING when `compat` is null, and also when the compat has
 * neither strengths nor gaps (that is what a job without requirements looks like), so a caller that forgets the
 * null check still never shows a meaningless 0%.
 *
 * Optional props: `maxStrengths` (default 3), `strengthNotes` (skill key -> a short evidence note such as
 * "from LinkedIn", shown under the strength) and `className`.
 */
export function CompatBar({
  compat,
  labels: customLabels,
  lang,
  sinceStart = null,
  maxGaps = 3,
  maxStrengths = 3,
  strengthNotes,
  className = "",
  view = "full",
}: {
  compat: Compat | null;
  sinceStart?: number | null;
  maxGaps?: number;
  maxStrengths?: number;
  strengthNotes?: Record<string, string>;
  className?: string;
  /**
   * "full": everything (the job pages). "summary": the % and the bar with the first gaps, the short card. "details":
   * the strengths and the gaps only, for a "More info" part under the summary.
   */
  view?: "full" | "summary" | "details";
} & ({ labels: CompatBarLabels; lang?: Lang } | { labels?: never; lang: Lang })) {
  if (!compat || compat.strengths.length + compat.gaps.length === 0) return null;

  const labels = customLabels ?? (lang === "bg" ? compatBg.bar : compatEn.bar);
  const percent = clampPercent(compat.percent);
  const strengths = compat.strengths.slice(0, Math.max(0, maxStrengths));
  const gaps = compat.gaps.slice(0, Math.max(0, maxGaps));
  const rise = typeof sinceStart === "number" && Number.isFinite(sinceStart) && sinceStart > 0 ? Math.round(sinceStart) : null;

  if (view === "summary") {
    // the pocket version: the % with its change, a thin bar, and the next things to learn on one line
    return (
      <div role="group" aria-label={labels.title} className={`space-y-2 ${className}`}>
        <div className="flex items-baseline justify-between gap-3">
          <p aria-hidden="true" className="flex items-end font-heading text-3xl leading-none font-bold text-heading">
            <Odometer value={percent} />
            <span className="mb-[0.1em] text-base">%</span>
          </p>
          {rise !== null && <p className="tick-pop rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-bold text-success" style={{ animationDelay: "700ms" }}>{labels.sinceStart(rise)}</p>}
        </div>
        <div role="meter" aria-label={labels.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}
          aria-valuetext={`${percent}%`} className="h-1.5 overflow-hidden rounded-full bg-sand-soft">
          <div className="grow-x cr-fill h-full rounded-full bg-linear-to-r from-accent via-accent-2 to-sand" style={{ width: `${percent}%` }} />
        </div>
        {gaps.length > 0 && (
          <p className="fade-in text-xs text-muted" style={{ "--i": 8 } as CSSProperties}>
            {labels.gaps}: <span className="font-semibold text-sun-ink">{gaps.map((g) => g.label).join(", ")}</span>
          </p>
        )}
      </div>
    );
  }

  const showHead = view !== "details";

  return (
    <div role="group" aria-label={labels.title} className={`space-y-4 ${className}`}>
      {showHead && <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-muted">{labels.title}</p>
          <p aria-hidden="true" className="mt-1 flex items-end font-heading text-4xl leading-none font-bold text-heading">
            <Odometer value={percent} />
            <span className="mb-[0.1em] text-xl">%</span>
          </p>
        </div>
        {rise !== null && <p className="tick-pop rounded-full bg-success-soft px-3 py-1 text-xs font-bold text-success" style={{ animationDelay: "700ms" }}>{labels.sinceStart(rise)}</p>}
      </div>}

      {showHead && <div
        role="meter"
        aria-label={labels.title}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent}%`}
        className="h-2.5 overflow-hidden rounded-full bg-sand-soft"
      >
        <div className="grow-x cr-fill h-full rounded-full bg-linear-to-r from-accent via-accent-2 to-sand" style={{ width: `${percent}%` }} />
      </div>}

      <div className={view === "full" ? "grid gap-4 sm:grid-cols-2" : "grid gap-4"}>
        <div>
          <p className="text-xs font-bold text-muted">{labels.strengths}</p>
          {strengths.length === 0 ? (
            <p className="mt-1.5 text-sm text-muted">{labels.noStrengths}</p>
          ) : (
            <ul className="cr-seq mt-1.5 space-y-1.5">
              {strengths.map((s, i) => {
                // an own property only: a skill called "constructor" must not pick up Object's function as its note
                const note = strengthNotes && Object.hasOwn(strengthNotes, s.skill) ? strengthNotes[s.skill] : null;
                return (
                  <li key={s.skill} className="flex items-start gap-2 text-sm" style={{ "--i": i } as CSSProperties}>
                    <Check size={16} strokeWidth={2.4} aria-hidden="true" className="cr-pop mt-0.5 shrink-0 text-success" style={{ "--i": i } as CSSProperties} />
                    <span className="min-w-0">
                      <span className="font-semibold break-words text-heading">{s.label}</span>
                      {typeof note === "string" && note !== "" && <span className="block text-xs text-muted">{note}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div>
          <p className="text-xs font-bold text-muted">{labels.gaps}</p>
          {gaps.length === 0 ? (
            labels.noGaps && <p className="mt-1.5 text-sm text-muted">{labels.noGaps}</p>
          ) : (
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {gaps.map((g, i) => (
                <li key={g.skill} className="cr-pop rounded-full bg-sun-soft px-2.5 py-0.5 text-xs font-bold text-sun-ink" style={{ "--i": i } as CSSProperties}>
                  {g.label}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
