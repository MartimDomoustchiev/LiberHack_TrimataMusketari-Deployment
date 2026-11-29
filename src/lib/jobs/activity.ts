import type { ExternalJob } from "@/lib/contracts";
import { todayInSofia } from "@/lib/dates";
import { DAY_MS, SEARCH_MAX_RESULTS } from "./limits";
import { parseIsoDate } from "./map-helpers";
import type { RunDeps } from "./types";

export const POST_MAX_AGE_DAYS = 30;
export const UNKNOWN_POST_MAX_AGE_DAYS = 7;

const closedNotice = /(?:no longer accepting applications|applications (?:are (?:now )?closed|have closed)|this job (?:is no longer available|has expired|is closed)|(?:job|listing) (?:has )?expired|position (?:has been|is) filled|обявата (?:вече не е активна|е (?:изтекла|неактивна|архивирана))|срокът за кандидатстване (?:е изтекъл|изтече)|позицията е заета|не (?:се )?приемат (?:повече )?кандидатури)/iu;
const remoteLocation = /(?:\bremote\b|дистанционн[ао]|отдалечен[ао]|работа от вкъщи)/iu;
const remoteDescription = /(?:\b(?:fully remote|remote work (?:available|possible)|work remotely|work from home)\b|възможност за дистанционна работа|позицията е дистанционна|можеш да работиш дистанционно)/iu;

export function hasClosedNotice(text: string | null | undefined): boolean {
  return closedNotice.test(text ?? "");
}

export function saysRemote(text: string | null | undefined, description?: string | null): boolean {
  return remoteLocation.test(text ?? "") || remoteDescription.test(description ?? "");
}

/** A date-only deadline stays open through that day in Sofia. Timestamps expire at the stated instant. */
export function readJobDeadline(value: unknown): string | null {
  const iso = parseIsoDate(value);
  return iso && typeof value === "string" && !/[T ]\d{2}:\d{2}/i.test(value.trim()) ? iso.slice(0, 10) : iso;
}

export function isActiveJob(
  job: Pick<ExternalJob, "postedAt" | "closed" | "validThrough" | "description"> & { fetchedAt: string },
  now = new Date(),
): boolean {
  if (job.closed || hasClosedNotice(job.description)) return false;
  if (job.validThrough) {
    const deadline = readJobDeadline(job.validThrough);
    if (!deadline || (deadline.length === 10 ? deadline < todayInSofia(now) : Date.parse(deadline) <= now.getTime())) return false;
  }

  const posted = parseIsoDate(job.postedAt);
  const fetched = parseIsoDate(job.fetchedAt);
  const age = now.getTime() - Date.parse(posted ?? fetched ?? "");
  // Date-only values are stored at UTC midnight, including a source's current local date.
  return age >= (posted ? -DAY_MS : 0) && age <= (posted ? POST_MAX_AGE_DAYS : UNKNOWN_POST_MAX_AGE_DAYS) * DAY_MS;
}

/** Keep the date-rule result if availability could not be checked. */
export async function checkJobAvailability(jobs: ExternalJob[], checkActive: RunDeps["checkActive"]) {
  const batch = jobs.slice(0, SEARCH_MAX_RESULTS);
  const verdict = batch.length > 0 ? await checkActive?.(batch) : null;
  return verdict ? {
    active: batch.filter(job => verdict.has(job.url)),
    closed: batch.filter(job => !verdict.has(job.url)).map(job => ({ ...job, closed: true })),
  } : { active: jobs, closed: [] };
}
