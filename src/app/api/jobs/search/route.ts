import { NextResponse, type NextRequest } from "next/server";
import { requireV3Api } from "@/lib/career/guard";
import { getCareerT } from "@/lib/career/t";
import { handleSearchPost, requestOriginOf, MAX_BODY_LENGTH } from "@/lib/jobs/api";
import { apiDeps } from "@/lib/jobs/server";

/** Starting up to five Apify runs at once can take a few seconds. Segment config: seconds, within every Vercel plan's limit. */
export const maxDuration = 120;

/**
 * POST /api/jobs/search  { keyword }  ->  { runs: [{ id, source, name }], own: [card] }
 * Starts (or reuses) one run per active job site. The page then polls GET /api/jobs/search/[id] for each run.
 * Flag off -> 404, signed out -> 401, an Origin that is neither the site's own nor the one the request arrived on -> 403.
 */
export async function POST(request: NextRequest) {
  const auth = await requireV3Api();
  if ("response" in auth) return auth.response;

  // refuse a big body before reading it
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_LENGTH) return json({ error: "invalid" }, 413);
  const rawBody = (await request.text()).slice(0, MAX_BODY_LENGTH + 1);

  const { c, t } = await getCareerT();
  const { status, body } = await handleSearchPost(
    { origin: request.headers.get("origin"), requestOrigin: requestOriginOf(request.url, request.headers), rawBody, userId: auth.user.id },
    apiDeps(auth.supabase, auth.user.id, c.jobs.ownSite, t),
  );
  return json(body, status);
}

/** Search results belong to one person and change while a run is going: never cached. */
function json(body: unknown, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
