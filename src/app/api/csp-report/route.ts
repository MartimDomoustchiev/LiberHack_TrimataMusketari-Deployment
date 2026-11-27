import { NextResponse, type NextRequest } from "next/server";

/**
 * Where browsers send Content-Security-Policy violation reports (the policy is report-only for now).
 * Reports go to the server log, so a violation can be seen before the policy is enforced.
 * The body is capped, and nothing is stored.
 */
export async function POST(request: NextRequest) {
  const text = (await request.text()).slice(0, 4000);
  console.warn("[csp-report]", text);
  return new NextResponse(null, { status: 204 });
}
