/**
 * The five sections of the signed-in menu (2026-11-29): Начало · Моят път · Работа · CV · Профил.
 * There is no messages section: a conversation is about a job post and is opened from it (it belongs to Работа).
 * Every page belongs to one section; a section with several pages shows them as tabs under the header, and phones get
 * the sections as a bottom tab bar. Pure functions, so the rules are unit-tested (tests/sections.test.ts).
 */

export type SectionId = "home" | "path" | "work" | "cv" | "profile";
export type SectionPage = { href: string; label: string };
export type NavSection = {
  id: SectionId;
  label: string;
  /** Where the section's own link goes (its first page). */
  href: string;
  /** Shown as tabs under the header when there is more than one. */
  pages: SectionPage[];
  /** Other routes that belong to the section without a tab of their own (a level, a listing, an old URL). */
  also: string[];
};

export type SectionLabels = {
  home: string; path: string; work: string; cv: string; profile: string;
  allJobs: string; company: string; cvBuilder: string; log: string; publicProfile: string; settings: string; admin: string;
};

export type SectionInput = {
  role: "youth" | "experienced" | "employer";
  hasCompany: boolean;
  isAdmin: boolean;
  userId: string;
  labels: SectionLabels;
};

export function buildSections({ role, hasCompany, isAdmin, userId, labels: l }: SectionInput): NavSection[] {
  const section = (id: SectionId, label: string, pages: SectionPage[], also: string[] = []): NavSection =>
    ({ id, label, href: pages[0].href, pages, also });
  const home = section("home", l.home, [{ href: "/dashboard", label: l.home }]);
  const profile = section("profile", l.profile, [
    ...(role === "employer" ? [] : [{ href: `/profile/${userId}`, label: l.publicProfile }]),
    { href: "/settings", label: l.settings },
    ...(isAdmin ? [{ href: "/admin", label: l.admin }] : []),
  ], ["/billing", "/onboarding"]);
  // Работа: our listings and the ads from other job sites on one page; a conversation is about a job post
  const jobRoutes = ["/jobs", "/listings", "/messages", "/applications"];

  if (role === "employer") {
    // employer accounts from before company accounts: their company page holds the listings
    const work = section("work", l.company, [{ href: "/company", label: l.company }], ["/internships", ...jobRoutes]);
    return [home, work, profile];
  }

  // Моят път is the game: the map, its levels (/learn/…), the boss interviews and the careers behind the dream
  const path = section("path", l.path, [{ href: "/path", label: l.path }], ["/learn", "/interview", "/career"]);
  const work = section("work", l.work, [
    { href: "/internships", label: l.allJobs },
    ...(hasCompany ? [{ href: "/company", label: l.company }] : []),
  ], jobRoutes);
  // CV: the AI CV builder and the achievements it is written from
  const cv = section("cv", l.cv, [{ href: "/cv", label: l.cvBuilder }, { href: "/log", label: l.log }]);
  return [home, path, work, cv, profile];
}

const matches = (pathname: string, root: string) => pathname === root || pathname.startsWith(root + "/");

/** The section a URL belongs to: the longest matching page or extra route wins. Undefined for other people's pages. */
export function activeSection(pathname: string, sections: readonly NavSection[]): NavSection | undefined {
  let best: NavSection | undefined;
  let length = 0;
  for (const s of sections) {
    for (const root of [...s.pages.map((p) => p.href), ...s.also]) {
      if (matches(pathname, root) && root.length > length) {
        best = s;
        length = root.length;
      }
    }
  }
  return best;
}

/** The tab of the section that is open, if any. */
export function activePage(pathname: string, section: NavSection | undefined): SectionPage | undefined {
  return section?.pages.filter((p) => matches(pathname, p.href)).sort((a, b) => b.href.length - a.href.length)[0];
}

/** Full-screen pages (a level, an interview, a conversation, an application) have no tab bar or section tabs. */
export function hidesTabs(pathname: string): boolean {
  return /^\/(learn|interview|messages)\/[^/]+\/?$/.test(pathname)
    || /^\/internships\/[^/]+\/apply\/?$/.test(pathname)
    || matches(pathname, "/onboarding")
    || matches(pathname, "/cv/print");
}
