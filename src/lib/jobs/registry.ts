import type { ExternalSourceId } from "@/lib/compat/contracts-shim";
import type { JobSource } from "@/lib/jobs/source";
import { jobsBg } from "@/lib/jobs/sources/jobs-bg";
import { devBg } from "@/lib/jobs/sources/dev-bg";
import { jobtigerBg } from "@/lib/jobs/sources/jobtiger-bg";
import { zaplataBg } from "@/lib/jobs/sources/zaplata-bg";
import { linkedinJobs } from "@/lib/jobs/sources/linkedin-jobs";

/** The five job sites, in the order their results are shown when scores tie. */
export const JOB_SOURCES: readonly JobSource[] = [devBg, jobsBg, jobtigerBg, zaplataBg, linkedinJobs];

/** Off-by-default sources (see `JobSource.optIn`) need their env var set to "1". */
export function isSourceEnabled(source: JobSource, env: Record<string, string | undefined> = process.env): boolean {
  return !source.optIn || env[source.optIn] === "1";
}

/** The sources searches and link imports may actually use. */
export function activeSources(env: Record<string, string | undefined> = process.env): JobSource[] {
  return JOB_SOURCES.filter((s) => isSourceEnabled(s, env));
}

export function sourceById(id: string): JobSource | undefined {
  return JOB_SOURCES.find((s) => s.id === id);
}

export function sourceIds(): ExternalSourceId[] {
  return JOB_SOURCES.map((s) => s.id);
}

/** Which site a pasted link belongs to, or null for an unknown site or a link that is not https. */
export function sourceForUrl(raw: string): JobSource | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  return JOB_SOURCES.find((s) => s.matches(url)) ?? null;
}
