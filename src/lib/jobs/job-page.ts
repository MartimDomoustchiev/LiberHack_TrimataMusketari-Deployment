import { compatibility, hasRequirements } from "@/lib/compat/engine";
import type { Compat, JobLevel, JobProfile, Requirement } from "@/lib/contracts";
import type { ExternalSourceId } from "@/lib/jobs/types";
import { requirementsFromTechStack, sanitizeRequirements } from "@/lib/compat/requirements-core";
import { isActiveJob } from "@/lib/jobs/activity";
import { inferLevel } from "@/lib/jobs/level";
import { MAX_AI_TEXT } from "@/lib/jobs/pasted";
import { errorKind } from "@/lib/jobs/runs";
import { NotReadyError, rethrowNotReady } from "@/lib/jobs/store";
import type { ExternalJobRow, PageDeps } from "@/lib/jobs/types";
import { isUuid, safeHttpsUrl } from "@/lib/jobs/urls";

/**
 * The data behind the two job pages. Pure of Next.js and the database (everything comes in through `deps`), so the
 * "pasted link -> job page with the bar" flow is tested end to end with fakes.
 */

/** How much of an ad's description the page shows. */
export const DESCRIPTION_SHOW = 6000;

export type JobDetail = {
  id: string;
  source: ExternalSourceId;
  siteName: string;
  title: string;
  company: string | null;
  city: string | null;
  salaryText: string | null;
  postedAt: string | null;
  /** The original post, https only. */
  url: string | null;
  /** Only for the signed-in user who asked for this ad: never put it on a public or indexed page. */
  description: string | null;
};

export type JobPageData = { job: JobDetail; compat: Compat | null; profileId: string | null; level: JobLevel };
export type JobPageResult = { ok: true; data: JobPageData } | { ok: false; reason: "not-found" | "not-ready" | "error" };

function clipText(value: string | null, max: number): string | null {
  if (!value) return null;
  return value.length > max ? `${value.slice(0, max).trimEnd()}…` : value;
}

/**
 * The job's requirements and the id of its saved profile (if any):
 *  1. a saved profile (`external_jobs.job_profile_id`) with requirements is used as it is;
 *  2. a tech stack from the site (dev.bg) is turned into requirements directly, with no AI;
 *  3. otherwise the model reads the description ONCE (one unit of the hourly AI quota), and the result is saved,
 *     so the next visit does not ask again. Nothing that comes back empty is saved (the model may just have been busy).
 * The percentage is computed from these requirements in memory, so it shows even when saving is not possible yet.
 */
async function requirementsFor(deps: PageDeps, job: ExternalJobRow): Promise<{ requirements: Requirement[]; profileId: string | null }> {
  let knownProfileId: string | null = null;
  if (job.jobProfileId) {
    const profile = await deps.loadJobProfile(job.jobProfileId).catch(() => null);
    if (profile) {
      knownProfileId = profile.id;
      const cleaned = sanitizeRequirements(profile.requirements, { level: profile.level });
      if (cleaned.length > 0) return { requirements: cleaned, profileId: profile.id };
    }
  }

  const level = inferLevel(job.title);
  let requirements = requirementsFromTechStack(job.techStack, level);
  if (requirements.length === 0 && (job.description || job.title)) {
    try {
      // `guard` is asked just before the model call: one unit of the hourly AI quota. Without quota the keyword fallback still runs.
      requirements = sanitizeRequirements(
        await deps.extractRequirements({
          title: job.title,
          description: job.description ? job.description.slice(0, MAX_AI_TEXT) : null,
          level,
          lang: deps.lang,
          guard: async () => (await deps.takeQuota("job-reqs")).ok,
        }),
        { level },
      );
    } catch (err) {
      console.error("job page: reading the requirements failed:", errorKind(err));
    }
  }

  let profileId = knownProfileId;
  if (requirements.length > 0) {
    const saved = await deps
      .saveJobProfile({
        source: "external",
        title: job.title,
        company: job.company,
        city: job.city,
        url: job.url,
        level,
        requirements,
      })
      .catch(() => null);
    if (saved) {
      profileId = saved.id;
      if (job.jobProfileId !== saved.id) {
        await deps.store.setJobProfileId(job.id, saved.id).catch(rethrowNotReady);
      }
    }
  }
  return { requirements, profileId };
}

/**
 * The page of an ad from another site. The user may open it only when it is in one of THEIR OWN runs: `external_jobs`
 * is shared by everyone, so knowing an id is not enough. Not allowed and not existing look the same: "not-found".
 */
export async function loadExternalJobPage(deps: PageDeps, input: { userId: string; jobId: string }): Promise<JobPageResult> {
  if (!isUuid(input.jobId)) return { ok: false, reason: "not-found" };
  try {
    if (!(await deps.store.userCanSeeJob(input.userId, input.jobId))) return { ok: false, reason: "not-found" };
    const [job] = await deps.store.getJobsByIds([input.jobId]);
    if (!job || !isActiveJob(job, deps.now())) return { ok: false, reason: "not-found" };

    const [{ requirements, profileId }, levels] = await Promise.all([requirementsFor(deps, job), deps.loadLevels().catch(() => new Map())]);
    return {
      ok: true,
      data: {
        job: {
          id: job.id,
          source: job.source,
          siteName: deps.sourceById(job.source)?.name ?? job.source,
          title: job.title,
          company: job.company,
          city: job.city,
          salaryText: job.salaryText,
          postedAt: job.postedAt,
          url: safeHttpsUrl(job.url),
          description: clipText(job.description, DESCRIPTION_SHOW),
        },
        compat: hasRequirements({ requirements }) ? compatibility(levels, { requirements }) : null,
        profileId,
        level: inferLevel(job.title),
      },
    };
  } catch (err) {
    if (err instanceof NotReadyError) return { ok: false, reason: "not-ready" };
    console.error("loadExternalJobPage failed:", errorKind(err));
    return { ok: false, reason: "error" };
  }
}

/**
 * Makes sure an ad has a saved profile and returns its id (null when profiles can't be saved yet). Used by
 * "Educate me for this job". Authorised like the page itself.
 */
export async function ensureJobProfileId(deps: PageDeps, input: { userId: string; jobId: string }): Promise<{ ok: true; profileId: string | null } | { ok: false; reason: "not-found" | "not-ready" | "error" }> {
  const page = await loadExternalJobPage(deps, input);
  return page.ok ? { ok: true, profileId: page.data.profileId } : page;
}

// ------------------------------------------------------------------ a pasted-text job

export type PastedPageData = {
  profile: Pick<JobProfile, "id" | "title" | "company" | "city" | "level">;
  url: string | null;
  compat: Compat | null;
};
export type PastedPageResult = { ok: true; data: PastedPageData } | { ok: false; reason: "not-found" | "not-ready" | "error" };

/** The page of a job built from pasted text (a `job_profiles` row: its title was moderated before it was saved, and any signed-in user may read those rows). */
export async function loadPastedJobPage(deps: PageDeps, input: { profileId: string }): Promise<PastedPageResult> {
  if (!isUuid(input.profileId)) return { ok: false, reason: "not-found" };
  try {
    const profile = await deps.loadJobProfile(input.profileId);
    if (!profile) return { ok: false, reason: "not-found" };
    const requirements = sanitizeRequirements(profile.requirements, { level: profile.level });
    const levels = requirements.length > 0 ? await deps.loadLevels().catch(() => new Map()) : new Map();
    return {
      ok: true,
      data: {
        profile: { id: profile.id, title: profile.title, company: profile.company, city: profile.city, level: profile.level },
        url: safeHttpsUrl(profile.url),
        compat: hasRequirements({ requirements }) ? compatibility(levels, { requirements }) : null,
      },
    };
  } catch (err) {
    if (err instanceof NotReadyError) return { ok: false, reason: "not-ready" };
    console.error("loadPastedJobPage failed:", errorKind(err));
    return { ok: false, reason: "error" };
  }
}
