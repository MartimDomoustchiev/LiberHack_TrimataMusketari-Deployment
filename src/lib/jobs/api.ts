import type { SkillKey } from "@/lib/compat/contracts-shim";
import { toExternalCard, toListingCard, type JobCardData, type ListingLike } from "@/lib/jobs/cards";
import { normalizeKeyword } from "@/lib/jobs/keyword";
import { advanceRun } from "@/lib/jobs/runs";
import { startSearch } from "@/lib/jobs/search";
import type { RunDeps, RunView } from "@/lib/jobs/types";
import { isUuid } from "@/lib/jobs/urls";

/**
 * The logic of the two job-search route handlers, with no Next.js in it, so it is tested with fakes.
 * The route files (`src/app/api/jobs/search/**`) only authenticate (`requireV3Api`), read the request and call these.
 *
 *  POST /api/jobs/search          { keyword }  ->  { runs: [{ id, source, name }], own: [card] }
 *  GET  /api/jobs/search/[run id]              ->  { run: { id, source, name, status, error }, jobs: [card] }
 *
 * Nothing from an actor is ever returned as it is: only cards (no description) built from our own rows.
 */

export type ApiResponse = { status: number; body: unknown };

export type ApiDeps = {
  run: RunDeps;
  /** `new URL(siteUrl()).origin`: the one origin POST requests may come from. */
  siteOrigin: string;
  loadLevels(): Promise<Map<SkillKey, number>>;
  /** Our own listings that match the keyword (already limited). */
  ownListings(keyword: string): Promise<ListingLike[]>;
  ownSiteName: string;
};

/** Longest request body we read. */
export const MAX_BODY_LENGTH = 2000;

/**
 * CSRF check for POST: the browser sends the page's origin, which must be the site's own (`siteUrl()`) or the origin
 * this very request arrived on (`requestOriginOf`): the second one is what makes previews, the .vercel.app alias, www
 * versus apex and another localhost port work without setting SITE_URL for each. A page on another site sends its own
 * origin, which is neither. A missing or odd Origin (including "null") is refused.
 */
export function originAllowed(origin: string | null | undefined, siteOrigin: string, requestOrigin?: string | null): boolean {
  if (!origin) return false;
  let given: string;
  try {
    given = new URL(origin).origin;
  } catch {
    return false;
  }
  if (given === "null") return false;
  return (siteOrigin !== "" && given === siteOrigin) || (!!requestOrigin && given === requestOrigin);
}

/**
 * The origin this request was sent to (host the browser typed), from the forwarding headers or the Host header, else the
 * request URL. Only ever COMPARED with the Origin header; it is never used to build a link.
 */
export function requestOriginOf(requestUrl: string, headers: { get(name: string): string | null }): string | null {
  const first = (v: string | null) => v?.split(",")[0]?.trim() || null;
  try {
    const url = new URL(requestUrl);
    const host = first(headers.get("x-forwarded-host")) ?? first(headers.get("host")) ?? url.host;
    const proto = first(headers.get("x-forwarded-proto")) ?? url.protocol.replace(":", "");
    if (proto !== "http" && proto !== "https") return null;
    return new URL(`${proto}://${host}`).origin;
  } catch {
    return null;
  }
}

const REASON_STATUS = {
  invalid: 400,
  "not-configured": 503,
  limit: 429,
  busy: 503,
  "not-ready": 503,
  error: 500,
} as const;

export async function handleSearchPost(
  input: { origin: string | null; requestOrigin?: string | null; rawBody: string; userId: string },
  deps: ApiDeps,
): Promise<ApiResponse> {
  if (!originAllowed(input.origin, deps.siteOrigin, input.requestOrigin)) return { status: 403, body: { error: "forbidden" } };
  if (input.rawBody.length > MAX_BODY_LENGTH) return { status: 413, body: { error: "invalid" } };
  let keyword: unknown;
  try {
    keyword = (JSON.parse(input.rawBody) as { keyword?: unknown } | null)?.keyword;
  } catch {
    return { status: 400, body: { error: "invalid" } };
  }
  if (typeof keyword !== "string") return { status: 400, body: { error: "invalid" } };

  const started = await startSearch(deps.run, { userId: input.userId, keyword });
  if (!started.ok && started.reason === "invalid") return { status: REASON_STATUS.invalid, body: { error: "invalid" } };

  // our own listings are the sixth source: answered straight from the database, no actor involved, so they are
  // returned even when the other sites can't be searched (not configured, busy, limit): every source is optional
  let own: JobCardData[] = [];
  try {
    const listings = await deps.ownListings(normalizeKeyword(keyword));
    if (listings.length > 0) {
      const levels = await deps.loadLevels().catch(() => new Map<SkillKey, number>());
      own = listings.map((l) => toListingCard(l, levels, deps.ownSiteName));
    }
  } catch {
    own = [];
  }
  if (!started.ok) return { status: REASON_STATUS[started.reason], body: { error: started.reason, own } };
  return {
    status: 200,
    body: { runs: started.runs.map(({ id, source, name }) => ({ id, source, name })), own },
  };
}

export async function handleRunGet(input: { id: string; userId: string }, deps: ApiDeps): Promise<ApiResponse> {
  if (!isUuid(input.id)) return { status: 404, body: { error: "not-found" } };
  const result = await advanceRun(deps.run, { runId: input.id, userId: input.userId });
  if (!result.ok) {
    if (result.reason === "not-found") return { status: 404, body: { error: "not-found" } };
    return { status: REASON_STATUS[result.reason], body: { error: result.reason } };
  }
  let jobs: JobCardData[] = [];
  if (result.jobs.length > 0) {
    const levels = await deps.loadLevels().catch(() => new Map<SkillKey, number>());
    jobs = result.jobs.map((job) => toExternalCard(job, levels, result.run.name));
  }
  const run: RunView = result.run;
  return { status: 200, body: { run, jobs } };
}
