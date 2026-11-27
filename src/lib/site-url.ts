/**
 * The ONE public address of the website, used for every link we send out
 * (verification and reset emails, Stripe return URLs, metadata).
 *
 * Never build these links from the incoming request: on Vercel a request can come from a
 * deployment-specific or team URL that is protected by Vercel login, and the link would
 * then send people to Vercel instead of the website.
 *
 * Order:
 *  1. SITE_URL (or NEXT_PUBLIC_SITE_URL), set explicitly. Ignored on Vercel if it points to localhost.
 *  2. VERCEL_PROJECT_PRODUCTION_URL, Vercel's production domain (also on preview deployments).
 *  3. http://localhost:3000 for local development.
 */
export function siteUrl(env: Record<string, string | undefined> = process.env): string {
  const onVercel = Boolean(env.VERCEL);
  const configured = (env.SITE_URL || env.NEXT_PUBLIC_SITE_URL || "").trim();
  if (configured && !(onVercel && /\/\/(localhost|127\.0\.0\.1)/.test(configured))) {
    return configured.replace(/\/+$/, "");
  }
  if (env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${env.VERCEL_PROJECT_PRODUCTION_URL.replace(/\/+$/, "")}`;
  return "http://localhost:3000";
}
