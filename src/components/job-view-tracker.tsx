"use client";

import { useEffect } from "react";
import { recordJobView } from "@/app/actions/job-history";
import type { JobRef } from "@/lib/jobs/history";

/** Records once that the person opened this job, so it shows in their history. Renders nothing. */
export function JobViewTracker({ job }: { job: JobRef }) {
  const { kind, id, title, company } = job;
  useEffect(() => {
    void recordJobView({ kind, id, title, company }).catch(() => undefined);
  }, [kind, id, title, company]);
  return null;
}
