import { Star } from "lucide-react";
import { toggleJobStar } from "@/app/actions/job-history";
import type { JobRef } from "@/lib/jobs/history";
import "@/styles/career.css";

/** The star on a job: saved jobs stay on the home page with their "what to learn" report. A plain form, no script. */
export function JobSaveForm({ job, starred, labels }: { job: JobRef; starred: boolean; labels: { save: string; saved: string; hint: string } }) {
  return (
    <form action={toggleJobStar} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="kind" value={job.kind} />
      <input type="hidden" name="id" value={job.id} />
      <input type="hidden" name="title" value={job.title} />
      <input type="hidden" name="company" value={job.company} />
      <input type="hidden" name="starred" value={starred ? "0" : "1"} />
      <button
        type="submit"
        aria-pressed={starred}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-surface px-5 text-sm font-bold text-heading transition active:scale-95 motion-reduce:active:scale-100 hover:bg-surface-2"
      >
        <Star size={16} aria-hidden="true" className={starred ? "tick-pop fill-sun text-sun" : ""} />
        {starred ? labels.saved : labels.save}
      </button>
      <span className="text-sm text-muted">{labels.hint}</span>
    </form>
  );
}
