import { NextResponse, type NextRequest } from "next/server";
import { requireV3Api } from "@/lib/career/guard";
import { getCareerT } from "@/lib/career/t";
import { handleRunGet } from "@/lib/jobs/api";
import { apiDeps } from "@/lib/jobs/server";

/** A poll that finds a finished run reads its dataset, checks availability, and saves the ads. */
export const maxDuration = 90;

/**
 * GET /api/jobs/search/[run id]  ->  { run: { id, source, name, status, error }, jobs: [card] }
 * Advances one run (asks Apify, saves the ads when it has finished) and returns it with its ads. Only a run of the
 * signed-in user is returned; another person's run looks exactly like a run that does not exist.
 * `params` is a promise in this version of Next.js.
 */
export async function GET(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireV3Api();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const { c, t } = await getCareerT();
  const { status, body } = await handleRunGet({ id, userId: auth.user.id }, apiDeps(auth.supabase, auth.user.id, c.jobs.ownSite, t));
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
