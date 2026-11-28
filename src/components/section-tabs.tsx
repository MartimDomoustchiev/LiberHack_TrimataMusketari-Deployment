import Link from "next/link";
import { isV3Enabled } from "@/lib/contracts/flags";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { Profile } from "@/lib/types";

type WorkPage = "/internships" | "/jobs" | "/career" | "/applications";
type PeoplePage = "/network" | "/messages" | "/discover";

export function SectionTabs({ page, profile, t }: {
  page: WorkPage | PeoplePage;
  profile: Pick<Profile, "role" | "onboarded"> | null;
  t: Dict;
}) {
  if (!profile?.onboarded || profile.role === "employer") return null;
  const people = page === "/network" || page === "/messages" || page === "/discover";
  const items = people ? [
    { href: "/network", label: t.network.navLabel },
    { href: "/messages", label: t.nav.messages },
    ...(profile.role === "experienced" ? [{ href: "/discover", label: t.nav.youth }] : []),
  ] : [
    { href: "/internships", label: t.jobs.nav.internships },
    ...(isV3Enabled() ? [
      { href: "/jobs", label: t.nav.jobs },
      { href: "/career", label: t.nav.careersTab },
    ] : []),
    ...(profile.role === "youth" ? [{ href: "/applications", label: t.jobs.nav.applications }] : []),
  ];
  if (items.length < 2) return null;

  return (
    <nav aria-label={people ? t.nav.people : t.nav.work} className="my-5 max-w-full overflow-x-auto overscroll-x-contain">
      <div className="flex w-max gap-1 rounded-2xl border border-border bg-surface-2 p-1">
        {items.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            aria-current={page === href ? "page" : undefined}
            className={`flex min-h-11 min-w-11 items-center justify-center whitespace-nowrap rounded-xl px-3 text-sm font-bold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand sm:px-4 ${page === href ? "bg-surface text-flame-ink shadow-card" : "text-muted hover:bg-surface hover:text-heading"}`}
          >
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
