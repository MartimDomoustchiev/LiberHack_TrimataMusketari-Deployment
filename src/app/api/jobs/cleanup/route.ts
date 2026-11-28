import { createHash, timingSafeEqual } from "node:crypto";
import { isV3Enabled } from "@/lib/contracts/flags";
import { DAY_MS, JOB_RETENTION_DAYS } from "@/lib/jobs/limits";
import { NotReadyError } from "@/lib/jobs/store";
import { supabaseJobsStore } from "@/lib/jobs/store-supabase";

const headers = { "Cache-Control": "no-store" };

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");
  if (!secret || !authorization || !timingSafeEqual(digest(authorization), digest(`Bearer ${secret}`))) {
    return new Response(null, { status: 401, headers });
  }
  if (!isV3Enabled()) return new Response(null, { status: 404, headers });

  const cutoff = new Date(Date.now() - JOB_RETENTION_DAYS * DAY_MS).toISOString();
  try {
    const deleted = await supabaseJobsStore().deleteJobsFetchedBefore(cutoff);
    return Response.json({ deleted }, { headers });
  } catch (error) {
    if (error instanceof NotReadyError) return Response.json({ deleted: 0 }, { headers });
    return new Response(null, { status: 500, headers });
  }
}
