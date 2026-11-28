export const V3_ROUTES = ["/learn", "/interview", "/career", "/jobs"];

/** Pages that need an account. The proxy sends signed-out visitors to /login, and robots.txt keeps search engines out. */
export const PROTECTED = [
  "/dashboard",
  "/me",
  "/onboarding",
  "/path",
  "/log",
  "/cv",
  "/discover",
  "/messages",
  "/settings",
  "/network",
  "/billing",
  "/admin",
  "/profile",
  "/applications",
  "/listings",
  ...V3_ROUTES,
];

/** Pages inside public sections that still need an account. */
export const PROTECTED_PATTERNS = [/^\/internships\/[^/]+\/apply\/?$/];

/** Public pages with nothing to index (forms, API, email links). */
export const NOT_INDEXED = [
  "/api",
  "/me",
  "/auth",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/internships/*/apply",
  "/career",
  "/jobs",
];
