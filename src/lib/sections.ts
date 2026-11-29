/**
 * The four sections of the signed-in menu: Начало · Кариера · Companies · CV (Кариера has the tabs Моят път, Кариера and Работа). The profile has no tab: the avatar at the top
 * right opens it (Settings, with the public profile and sign out), and admins get an Admin icon next to it.
 * There is no messages section: a conversation is about a job post and is opened from it (it belongs to Работа).
 * Every page belongs to one section; a section with several pages shows them as tabs under the header, and phones get
 * the sections as a bottom tab bar. Pure functions, so the rules are unit-tested (tests/sections.test.ts).
 */

export type SectionId = "home" | "career" | "companies" | "cv";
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
  home: string; path: string; career: string; jobs: string; cv: string;
  company: string; cvBuilder: string; log: string;
  /** The middle tab of Кариера (its own page); the other two tabs are the Моят път and Работа sections' labels. */
  careerCareer: string;
};

export type SectionInput = {
  role: "youth" | "experienced" | "employer";
  labels: SectionLabels;
};

/** Switch for the "My path" tab under Кариера. Off: the tab is hidden, the path page itself still works and still belongs to Кариера. */
export const SHOW_PATH_TAB: boolean = false;

export function buildSections({ role, labels: l }: SectionInput): NavSection[] {
  const section = (id: SectionId, label: string, pages: SectionPage[], also: string[] = []): NavSection =>
    ({ id, label, href: pages[0].href, pages, also });
  const home = section("home", l.home, [{ href: "/dashboard", label: l.home }]);
  // Jobs: our listings and the ads from other job sites on one page; a conversation is about a job post
  const jobRoutes = ["/jobs", "/listings", "/messages"];
  // Companies: each person's companies (several, each with its own page); "/company" is the old address
  const companyRoutes = ["/company"];

  if (role === "employer") {
    // employer accounts from before company accounts: their company page holds the listings
    const companies = section("companies", l.company, [{ href: "/companies", label: l.company }], ["/internships", ...jobRoutes, ...companyRoutes]);
    return [home, companies];
  }

  // Кариера has three tabs: Моят път (the game: the map, its levels and the boss interviews), Кариера (the dream career,
  // LinkedIn, certificates) and Работа (our listings, the ads from other sites and the paste-a-link)
  const career = section("career", l.career, [
    ...(SHOW_PATH_TAB ? [{ href: "/path", label: l.path }] : []),
    { href: "/career/career", label: l.careerCareer },
    { href: "/internships", label: l.jobs },
  ], ["/path", "/learn", "/interview", ...jobRoutes]);
  // Companies is always here: a person adds his first company from it (several companies, each with its own page)
  const companies = section("companies", l.company, [{ href: "/companies", label: l.company }], companyRoutes);
  // CV: the AI CV builder and the achievements it is written from
  const cv = section("cv", l.cv, [{ href: "/cv", label: l.cvBuilder }, { href: "/log", label: l.log }]);
  return [home, career, companies, cv];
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
