"use client";

import { useActionState, useEffect, useState, type CSSProperties } from "react";
import { whatToLearn, type WhatToLearnState } from "@/app/actions/what-to-learn";
import { MorphButton } from "@/components/career/morph-button";
import { Skeleton, Tag } from "@/components/ui";
import type { WhatToLearnReport } from "@/lib/learn/what-to-learn";
import type { WhatToLearnLabels } from "@/lib/learn/what-to-learn";
import "@/styles/career.css";

const TONE = { first: "flame", next: "lagoon", later: "sun" } as const;
const EDGE = { first: "border-s-flame", next: "border-s-lagoon", later: "border-s-sun" } as const;

const step = (i: number) => ({ "--i": i }) as CSSProperties;

/** The button and, after a press, the report: what to learn for this job, in order, and why. */
export function WhatToLearnPanel({ kind, id, labels, initial = null }: {
  kind: "listing" | "external" | "pasted";
  id: string;
  labels: WhatToLearnLabels;
  /** The report saved in the person's job history, shown at once (a new press makes a fresh one). */
  initial?: WhatToLearnReport | null;
}) {
  const [state, action, pending] = useActionState<WhatToLearnState, FormData>(whatToLearn, initial ? { ok: true, report: initial } : undefined);
  // a report that was just made arrives with a cascade; one that was saved earlier is simply there
  const fresh = state?.ok === true && state.report !== initial;
  return (
    <div className="space-y-4">
      <form action={action}>
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="id" value={id} />
        <MorphButton busy={pending} busyLabel={labels.pending}>
          {labels.button}
        </MorphButton>
      </form>
      {pending && <Working label={labels.pending} />}
      {!pending && state && !state.ok && <p role="status" className="shake text-sm text-danger">{state.error}</p>}
      {!pending && state?.ok && <Report report={state.report} labels={labels} fresh={fresh} />}
    </div>
  );
}

/**
 * While the guide is made: one status line in words, a three-part progress that fills as time passes (the work has no
 * real steps to report, so it only shows that something is moving), and the shape of the report as a skeleton, so the
 * answer drops into space that is already there.
 */
function Working({ label }: { label: string }) {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    const a = window.setTimeout(() => setStage(1), 1800);
    const b = window.setTimeout(() => setStage(2), 4600);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, []);
  return (
    <div className="fade-in space-y-5" aria-busy="true">
      <div role="status" className="space-y-2">
        <p className="text-sm font-semibold text-heading">{label}</p>
        <div className="cr-steps" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <i key={i} data-on={stage > i} data-live={stage === i} />
          ))}
        </div>
      </div>
      <div className="space-y-2" aria-hidden="true">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-4/5" />
      </div>
      <div className="space-y-3" aria-hidden="true">
        <Skeleton className="h-6 w-32" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-2 rounded-2xl border border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-5 w-14 rounded-full" />
            </div>
            <Skeleton className="h-4 w-11/12" />
          </div>
        ))}
      </div>
    </div>
  );
}

function Report({ report, labels, fresh }: { report: WhatToLearnReport; labels: WhatToLearnLabels; fresh: boolean }) {
  // the cascade is capped, so a long report never makes anyone wait
  const at = (i: number) => (fresh ? Math.min(i, 8) : 0);
  return (
    <div className="space-y-5">
      <p className={`text-foreground ${fresh ? "fade-in" : ""}`}>{report.summary}</p>
      {report.learn.length > 0 && (
        <section aria-label={labels.learnTitle} className="space-y-3">
          <h3 className={`font-heading text-lg font-bold text-heading ${fresh ? "rise" : ""}`} style={step(1)}>{labels.learnTitle}</h3>
          <ol className="space-y-3">
            {report.learn.map((item, i) => (
              <li
                key={item.skill}
                className={`rounded-2xl border border-s-4 border-border bg-surface px-4 py-3 ${EDGE[item.priority]} ${fresh ? "rise" : ""}`}
                style={step(at(i + 2))}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold text-heading">{item.skill}</p>
                  <span className={`inline-flex ${fresh ? "tick-pop" : ""}`} style={fresh ? { animationDelay: `${at(i + 2) * 45 + 280}ms` } : undefined}>
                    <Tag tone={TONE[item.priority]}>{labels[item.priority]}</Tag>
                  </span>
                </div>
                <p className="mt-1 text-sm text-foreground">{item.why}</p>
              </li>
            ))}
          </ol>
        </section>
      )}
      {report.tips.length > 0 && (
        <section aria-label={labels.tipsTitle} className={`space-y-2 ${fresh ? "rise" : ""}`} style={step(at(report.learn.length + 3))}>
          <h3 className="font-heading text-lg font-bold text-heading">{labels.tipsTitle}</h3>
          <ul className="list-disc space-y-1 pl-5 text-foreground">
            {report.tips.map((tip) => <li key={tip}>{tip}</li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
