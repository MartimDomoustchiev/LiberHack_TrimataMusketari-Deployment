import type { Role } from "@/lib/types";

export type Section = "home" | "learn" | "work" | "people" | "profile" | "listings" | "talent" | "messages";

const learnerSections: [Section, string[]][] = [
  ["learn", ["/learn", "/path", "/interview"]],
  ["work", ["/internships", "/jobs", "/career", "/applications"]],
  ["people", ["/network", "/messages", "/discover"]],
];

const employerSections: [Section, string[]][] = [
  ["listings", ["/listings"]],
  ["talent", ["/discover"]],
  ["messages", ["/messages"]],
];

const profileRoutes = ["/me", "/log", "/cv", "/settings", "/billing", "/admin"];
const matches = (pathname: string, root: string) => pathname === root || pathname.startsWith(root + "/");

/** Resolve the section independently of the URL its main link points to. */
export function sectionForPath(pathname: string, role: Role, userId: string): Section | undefined {
  if (matches(pathname, "/dashboard")) return "home";
  const otherPeople = role === "employer" ? "talent" : "people";
  if (matches(pathname, "/profile")) {
    return pathname.split("/")[2] === userId ? "profile" : otherPeople;
  }
  if (profileRoutes.some((route) => matches(pathname, route))) return "profile";

  const sections = role === "employer" ? employerSections : learnerSections;
  for (const [section, routes] of sections) {
    if (routes.some((route) => matches(pathname, route))) return section;
  }
}

export function hidesBottomTabs(pathname: string): boolean {
  return /^\/(learn|interview|messages)\/[^/]+\/?$/.test(pathname)
    || /^\/internships\/[^/]+\/apply\/?$/.test(pathname)
    || matches(pathname, "/onboarding")
    || matches(pathname, "/cv/print");
}
