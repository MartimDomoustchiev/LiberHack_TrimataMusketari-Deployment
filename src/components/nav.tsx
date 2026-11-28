import { Suspense } from "react";
import Link from "next/link";
import { Bell, LogOut, Settings, UserPlus } from "lucide-react";
import { avatarUrl } from "@/lib/anonymous";
import { getOptionalUser } from "@/lib/session";
import { signOut } from "@/app/actions/auth";
import { Avatar, LogoMark } from "@/components/ui";
import { Notifications } from "@/components/notifications";
import { MobileMenu, NavLinks, PublicLinks, type NavItem } from "@/components/nav-links";
import { getT } from "@/lib/i18n/server";
import type { Dict } from "@/lib/i18n/dictionaries";

const menuLink = "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-bold text-heading hover:bg-surface-2";
const pillOutline =
  "inline-flex min-h-9 items-center rounded-full border border-border bg-surface px-4 text-sm font-semibold text-heading transition hover:border-heading/40";
const pillSolid = "inline-flex min-h-9 items-center rounded-full bg-brand px-4 text-sm font-bold text-brand-fg transition hover:brightness-110";

function links(t: Dict): Record<"youth" | "experienced" | "employer", NavItem[]> {
  return {
    youth: [
      { href: "/dashboard", label: t.nav.home, icon: "home" },
      { href: "/internships", label: t.jobs.nav.internships, icon: "internships" },
      { href: "/path", label: t.nav.path, icon: "path" },
      { href: "/log", label: t.nav.log, icon: "log" },
      { href: "/cv", label: t.nav.cv, icon: "cv" },
      { href: "/network", label: t.network.navLabel, icon: "network" },
      { href: "/messages", label: t.nav.messages, icon: "messages" },
    ],
    experienced: [
      { href: "/dashboard", label: t.nav.home, icon: "home" },
      { href: "/discover", label: t.nav.youth, icon: "youth" },
      { href: "/network", label: t.network.navLabel, icon: "network" },
      { href: "/log", label: t.nav.log, icon: "log" },
      { href: "/messages", label: t.nav.messages, icon: "messages" },
    ],
    employer: [
      { href: "/dashboard", label: t.nav.home, icon: "home" },
      { href: "/listings", label: t.jobs.nav.listings, icon: "listings" },
      { href: "/discover", label: t.nav.findTalent, icon: "discover" },
      { href: "/messages", label: t.nav.messages, icon: "messages" },
      { href: "/billing", label: t.billing.navLabel, icon: "premium" },
    ],
  };
}

function publicLinks(t: Dict): NavItem[] {
  return [
    { href: "/internships", label: t.jobs.nav.internships, icon: "internships" },
    { href: "/#how", label: t.jobs.nav.howItWorks, icon: "info" },
    { href: "/pricing", label: t.jobs.nav.pricing, icon: "pricing" },
    { href: "/employers", label: t.jobs.nav.employers, icon: "employers" },
  ];
}

/** Shown while the bell's data loads, so the header does not jump. */
function BellPlaceholder() {
  return (
    <span className="flex size-11 items-center justify-center text-muted md:size-9" aria-hidden="true">
      <Bell size={19} />
    </span>
  );
}

/** Render the menu for the current account and enabled features. */
export async function Nav({ v3Enabled }: { v3Enabled: boolean }) {
  const [{ user, profile }, { t }] = await Promise.all([getOptionalUser(), getT()]);
  const items = profile?.onboarded ? [...links(t)[profile.role]] : [];
  const showV3 = v3Enabled && profile?.onboarded && profile.role === "youth";
  if (showV3) {
    items.push(
      { href: "/learn", label: t.nav.learn, icon: "learn" },
      { href: "/interview", label: t.nav.interview, icon: "interview" },
      { href: "/career", label: t.nav.career, icon: "career" },
      { href: "/jobs", label: t.nav.jobs, icon: "discover" },
    );
  } else if (v3Enabled && profile?.onboarded && profile.role === "experienced") {
    // Experienced job seekers get the same v3 menu as young people (decided 2026-11-28): lessons, the chapter
    // interview, careers and jobs. The pages work for anyone who is not an employer.
    items.push(
      { href: "/learn", label: t.nav.learn, icon: "learn" },
      { href: "/interview", label: t.nav.interview, icon: "interview" },
      { href: "/career", label: t.nav.career, icon: "career" },
      { href: "/jobs", label: t.nav.jobs, icon: "discover" },
    );
  }
  if (profile?.is_admin) items.push({ href: "/admin", label: t.nav.admin, icon: "admin" });
  const pub = user ? [] : publicLinks(t);

  return (
    <header className="no-print sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur-lg">
      <nav className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:px-6 md:h-[4.5rem] md:gap-3" aria-label={t.nav.top}>
        <Link href={user ? "/dashboard" : "/"} className="flex shrink-0 items-center gap-2 font-heading text-xl font-bold text-heading">
          <LogoMark />
          <span>
            One<span className="text-accent">ForAll</span>
          </span>
        </Link>
        {user ? <NavLinks items={items} compact={showV3} /> : <PublicLinks items={pub} />}
        <div className="ml-auto hidden items-center gap-2 md:flex">
          {user ? (
            <>
              {profile?.onboarded && (
                <>
                  <Suspense fallback={<BellPlaceholder />}>
                    <Notifications />
                  </Suspense>
                  <Link
                    href="/settings"
                    className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 text-sm font-bold text-muted transition hover:bg-surface-2 hover:text-heading"
                  >
                    <Avatar name={profile.full_name || "Me"} size={30} src={avatarUrl(profile.avatar_path)} />
                    <Settings size={15} aria-hidden="true" />
                    <span className="sr-only">{t.common.settings}</span>
                  </Link>
                </>
              )}
              <form action={signOut}>
                <button
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-muted transition hover:bg-surface-2 hover:text-danger"
                  aria-label={t.common.signOut}
                  title={t.common.signOut}
                >
                  <LogOut size={18} aria-hidden="true" />
                </button>
              </form>
            </>
          ) : (
            <>
              <Link href="/login" className={pillOutline}>
                {t.common.signIn}
              </Link>
              <Link href="/signup" className={pillSolid}>
                {t.jobs.nav.signUp}
              </Link>
            </>
          )}
        </div>
        <div className="ml-auto flex items-center gap-2 md:hidden">
          {!user && (
            <Link href="/login" className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-bold text-heading hover:text-brand">{t.common.signIn}</Link>
          )}
          {user && profile?.onboarded && (
            <Suspense fallback={<BellPlaceholder />}>
              <Notifications />
            </Suspense>
          )}
          <MobileMenu items={user ? items : pub} label={t.nav.menu}>
            {user ? (
              <>
                {profile?.onboarded && (
                  <Link href="/settings" className={menuLink}>
                    <Settings size={18} aria-hidden="true" /> {t.common.settings}
                  </Link>
                )}
                <form action={signOut}>
                  <button className={menuLink}>
                    <LogOut size={18} aria-hidden="true" /> {t.common.signOut}
                  </button>
                </form>
              </>
            ) : (
              <Link href="/signup" className={menuLink}>
                <UserPlus size={18} aria-hidden="true" /> {t.jobs.nav.signUp}
              </Link>
            )}
          </MobileMenu>
        </div>
      </nav>
    </header>
  );
}
