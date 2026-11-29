import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
// the only remote host the pages load things from: the project's Supabase address (profile photos)
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : "";

/**
 * Content-Security-Policy, in report-only mode: browsers report what the policy would block but block
 * nothing, so it can be tightened from real reports (see /api/csp-report) before it is enforced.
 * 'unsafe-inline' is needed by Next.js's own inline scripts and by style attributes on the pages.
 * form-action lists Stripe because checkout and the billing portal are reached through a form redirect.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabase}`.trim(),
  "font-src 'self'",
  "media-src 'self' blob:",
  `connect-src 'self' ${supabase} ${supabase.replace("https://", "wss://")}`.trim(),
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://checkout.stripe.com https://billing.stripe.com",
  "frame-ancestors 'none'",
  "report-uri /api/csp-report",
].join("; ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Content-Security-Policy-Report-Only", value: csp },
];

const nextConfig: NextConfig = {
  // server actions accept 1 MB by default; profile photos are allowed up to 2 MB (plus the form around them)
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    // some crawlers and link previews ask for the touch icon at the root without reading the page's <link>
    return [
      { source: "/apple-touch-icon.png", destination: "/apple-icon" },
      { source: "/apple-touch-icon-precomposed.png", destination: "/apple-icon" },
    ];
  },
  // hides Next.js's development badge (the "N" circle with the Route / Bundler menu); errors still show
  devIndicators: false,
  /* config options here */
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
