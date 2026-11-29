import { checkJobAvailability, hasClosedNotice, isActiveJob, readJobDeadline } from "@/lib/jobs/activity";
import { z } from "zod";
import type { ExternalJob } from "@/lib/contracts";
import { researchWeb, type ResearchPage } from "@/lib/ai/web-research";
import { canonicalJobUrl } from "@/lib/jobs/external";
import { fieldSpec, buildExternalJob } from "@/lib/jobs/map-job";
import { JOB_SOURCES, sourceForUrl } from "@/lib/jobs/registry";
import { DAY_MS, JOB_RETENTION_DAYS, userMaySearch } from "@/lib/jobs/limits";
import { normalizeKeyword, isUsableKeyword } from "@/lib/jobs/keyword";
import { NotReadyError } from "@/lib/jobs/store";
import { isZaplataAdPath } from "@/lib/jobs/sources/zaplata-bg";
import { runView } from "@/lib/jobs/runs";
import type { RunDeps } from "@/lib/jobs/types";
import type { StartSearchResult } from "@/lib/jobs/search";

export const JobsResearchSchema = z.object({
  jobs: z.array(z.object({
    title: z.string(), company: z.string(), city: z.string(), url: z.string(),
    status: z.enum(["active", "closed", "unknown"]), activeEvidence: z.string(), validThrough: z.string(),
    workMode: z.string(), postedAt: z.string(), description: z.string(), techStack: z.array(z.string()), salaryText: z.string(),
  })).max(20),
});

/** Only actual job URLs present in the tool's sources may become offers. */
export function groundedJobs(output: z.infer<typeof JobsResearchSchema>, sources: string[], now: Date, pages: ResearchPage[]): ExternalJob[] {
  const cited = new Set(sources.map(canonicalJobUrl).filter(Boolean));
  const unique = new Map<string, ExternalJob>();
  const normalize = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();
  const fetched = new Map(pages.map(page => [canonicalJobUrl(page.url), normalize(page.text)]));
  const spec = fieldSpec({ workMode: ["workMode"] });
  for (const candidate of output.jobs) {
    const source = sourceForUrl(candidate.url);
    const url = canonicalJobUrl(candidate.url);
    if (!source || !url || !cited.has(url)) continue;
    const page = fetched.get(url);
    const evidence = normalize(candidate.activeEvidence);
    if (candidate.status !== "active" || !page || evidence.length < 12 || evidence.length > 300
      || !page.includes(evidence) || hasClosedNotice(page)) continue;
    if (candidate.validThrough && !readJobDeadline(candidate.validThrough)) continue;
    const job = buildExternalJob(source, candidate, spec);
    if (!job || !isActiveJob({ ...job, fetchedAt: now.toISOString() }, now)) continue;
    // A site can have a public ad format even when its actor doesn't support individual links.
    if (source.id === "zaplata.bg" ? !isZaplataAdPath(new URL(url)) : !source.urlInput(job.url)) continue;
    if (source.id === "linkedin.com" && !/\/jobs\/view\//.test(new URL(job.url).pathname)) continue;
    unique.set(job.url, job);
  }
  return [...unique.values()].sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""));
}

export async function findCurrentJobs(query: string, now = new Date()): Promise<ExternalJob[]> {
  const result = await researchWeb({
    domains: JOB_SOURCES.map(source => source.id), schema: JobsResearchSchema, maxSearches: 5, fetchPages: true,
    prompt: `Today is ${now.toISOString().slice(0, 10)}. Find the best currently open jobs for this query in Bulgaria, including suitable remote work: ${JSON.stringify(query)}.
Search in English and Bulgarian. Prefer vacancies published within the last 30 days and the newest strong matches. Return up to 6 individual job posts, with their exact original URLs from the search results. Exclude closed/expired jobs, generic job-category pages and unrelated roles. For a pasted job URL, return only that exact job. Summarize requirements in at most 400 characters, without copying the full ad. Fill postedAt only when the source explicitly gives the posting date (ISO format). List only skills stated by the job. Leave unknown fields empty. Never infer a job from a generic search page.
Use web_fetch to open each exact job URL. Set status to active only if that job page offers applications for the vacancy and contains no closure notice. Return activeEvidence as an exact quote of 12–300 characters from the fetched page showing that applications are open, validThrough as the application deadline (YYYY-MM-DD) when given, and workMode as remote only if explicitly stated. Return an empty jobs array if no vacancy can be confirmed.`,
  });
  return groundedJobs(result.output, result.sources, now, result.pages);
}

export async function startResearchSearch(deps: RunDeps, input: { userId: string; keyword: unknown }): Promise<StartSearchResult> {
  const keyword = normalizeKeyword(input.keyword);
  if (!isUsableKeyword(keyword)) return { ok: false, reason: "invalid" };
  if (!deps.research?.configured()) return { ok: false, reason: "not-configured" };
  try {
    const now = deps.now();
    const since = new Date(now.getTime() - DAY_MS).toISOString();
    if (!userMaySearch(await deps.store.searchStartTimes(input.userId, since))) return { ok: false, reason: "limit" };
    if (!(await deps.research.takeQuota())) return { ok: false, reason: "limit" };
    const jobs = (await deps.research.find(keyword)).filter(job => isActiveJob({ ...job, fetchedAt: now.toISOString() }, now));
    const { active, closed } = await checkJobAvailability(jobs, deps.checkActive);
    await deps.store.deleteJobsFetchedBefore(new Date(now.getTime() - JOB_RETENTION_DAYS * DAY_MS).toISOString());
    const saved = await deps.store.upsertJobs([...closed, ...active], now.toISOString());
    const byUrl = new Map(saved.map(job => [job.url, job.id]));
    const rows = await Promise.all(deps.sources().map(source => deps.store.insertRun({
      userId: input.userId, source: source.id, keyword, url: null, apifyRunId: null,
      status: "done", resultIds: active.filter(job => job.source === source.id).flatMap(job => byUrl.get(job.url) ?? []),
      error: null, startedAt: now.toISOString(), finishedAt: now.toISOString(),
    })));
    return { ok: true, runs: rows.map(row => runView(row, deps.sourceById(row.source)?.name ?? row.source)) };
  } catch (error) {
    console.error("[job research]", error instanceof Error ? error.name : "unknown");
    return { ok: false, reason: error instanceof NotReadyError ? "not-ready" : "error" };
  }
}
