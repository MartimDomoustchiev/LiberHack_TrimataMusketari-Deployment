import { Suspense } from "react";
import Link from "next/link";
import { Bell, UserPlus } from "lucide-react";
import { avatarUrl } from "@/lib/anonymous";
import { getOptionalUser } from "@/lib/session";
import { Avatar, LogoMark } from "@/components/ui";
import { Notifications } from "@/components/notifications";
import { BottomTabs, MobileMenu, NavLinks, PublicLinks, type NavItem, type SectionItem } from "@/components/nav-links";
import { getT } from "@/lib/i18n/server";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { Role } from "@/lib/types";

const menuLink = "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-bold text-heading hover:bg-surface-2";
const pillOutline =
  "inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-border bg-surface px-3 text-sm font-semibold text-heading transition hover:border-heading/40 lg:px-4";
const pillSolid = "inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-brand px-3 text-sm font-bold text-brand-fg transition hover:brightness-110 lg:px-4";

function sectionLinks(t: Dict, role: Role, v3Enabled: boolean): SectionItem[] {
  return [
    { section: "home", href: "/dashboard", label: t.nav.home, icon: "home" },
    ...(role === "employer" ? [
      { section: "listings", href: "/listings", label: t.nav.listingsTab, icon: "listings" },
      { section: "talent", href: "/discover", label: t.nav.talent, icon: "discover" },
      { section: "messages", href: "/messages", label: t.nav.messages, icon: "messages" },
    ] as const : [
      { section: "learn", href: v3Enabled ? "/learn" : "/path", label: t.nav.learnTab, icon: "learn" },
      { section: "work", href: "/internships", label: t.nav.work, icon: "internships" },
      { section: "people", href: "/network", label: t.nav.people, icon: "people" },
    ] as const),
    { section: "profile", href: "/me", label: t.nav.profile, icon: "profile" },
  ];
}

function publicLinks(t: Dict): NavItem[] {
  return [
    { href: "/internships", label: t.jobs.nav.internships, icon: "internships" },
    { href: "/#how", label: t.jobs.nav.howItWorks, icon: "info" },
    { href: "/pricing", label: t.jobs.nav.pricing, icon: "pricing" },
    { href: "/employers", label: t.jobs.nav.employers, icon: "employers" },
  ];
}

/** Reserve the bell's space while its data loads. */
function BellPlaceholder() {
  return (
    <span className="flex size-11 items-center justify-center text-muted" aria-hidden="true">
      <Bell size={19} />
    </span>
  );
}

export async function Nav({ v3Enabled }: { v3Enabled: boolean }) {
  const [{ user, profile }, { t }] = await Promise.all([getOptionalUser(), getT()]);
  const sections = user && profile?.onboarded
    ? { items: sectionLinks(t, profile.role, v3Enabled), role: profile.role, userId: user.id }
    : null;
  const pub = user ? [] : publicLinks(t);

  return (
    <>
      <header className="no-print sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur-lg">
        <nav className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:px-6 md:h-18 lg:gap-3" aria-label={t.nav.top}>
          <Link href={user ? "/dashboard" : "/"} className="flex min-h-11 shrink-0 items-center gap-2 font-heading text-xl font-bold text-heading">
            <LogoMark />
            <span>
              One<span className="text-accent">ForAll</span>
            </span>
          </Link>
          {sections && <NavLinks {...sections} />}
          {user ? (
            profile?.onboarded && (
              <div className="ml-auto flex shrink-0 items-center gap-2">
                <Suspense fallback={<BellPlaceholder />}>
                  <Notifications />
                </Suspense>
                <Link
                  href="/me"
                  className="hidden size-11 items-center justify-center rounded-full transition hover:bg-surface-2 lg:flex"
                  aria-label={t.nav.profile}
                >
                  <Avatar name={profile.full_name} size={30} src={avatarUrl(profile.avatar_path)} />
                </Link>
              </div>
            )
          ) : (
            <>
              <PublicLinks items={pub} />
              <div className="ml-auto hidden shrink-0 items-center gap-2 md:flex">
                <Link href="/login" className={pillOutline}>
                  {t.common.signIn}
                </Link>
                <Link href="/signup" className={pillSolid}>
                  {t.jobs.nav.signUp}
                </Link>
              </div>
              <div className="ml-auto flex items-center gap-2 md:hidden">
                <Link href="/login" className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-bold text-heading hover:text-brand">
                  {t.common.signIn}
                </Link>
                <MobileMenu items={pub} label={t.nav.menu}>
                  <Link href="/signup" className={menuLink}>
                    <UserPlus size={18} aria-hidden="true" /> {t.jobs.nav.signUp}
                  </Link>
                </MobileMenu>
              </div>
            </>
          )}
        </nav>
      </header>
      {sections && <BottomTabs {...sections} label={t.nav.main} />}
    </>
  );
}
