import { Suspense } from "react";
import Link from "next/link";
import { Bell, LogOut, Presentation, Settings, ShieldCheck, UserPlus } from "lucide-react";
import { avatarUrl } from "@/lib/anonymous";
import { getOptionalUser } from "@/lib/session";
import { signOut } from "@/app/actions/auth";
import { Avatar, LogoMark } from "@/components/ui";
import { Notifications } from "@/components/notifications";
import { MobileMenu, PublicLinks, type NavItem } from "@/components/nav-links";
import { BottomTabs, HeaderSections, SectionTabs } from "@/components/section-nav";
import { buildSections, type SectionLabels } from "@/lib/sections";
import { getT } from "@/lib/i18n/server";
import type { Dict } from "@/lib/i18n/dictionaries";
import { hasCompany } from "@/lib/types";

const menuLink = "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-bold text-heading hover:bg-surface-2";
const pillOutline =
  "inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-border bg-surface px-3 text-sm font-semibold text-heading transition hover:border-heading/40 lg:px-4";
const pillSolid = "inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-brand px-3 text-sm font-bold text-brand-fg transition hover:brightness-110 lg:px-4";

function publicLinks(t: Dict): NavItem[] {
  return [
    { href: "/internships", label: t.jobs.nav.internships, icon: "internships" },
    { href: "/#how", label: t.jobs.nav.howItWorks, icon: "info" },
    { href: "/employers", label: t.jobs.nav.employers, icon: "employers" },
  ];
}

/** Shown while the bell's data loads, so the header does not jump. */
function BellPlaceholder() {
  return (
    <span className="flex size-11 items-center justify-center text-muted" aria-hidden="true">
      <Bell size={19} />
    </span>
  );
}

/** Section labels from the dictionaries. */
function sectionLabels(t: Dict): SectionLabels {
  return {
    home: t.nav.home, path: t.nav.path, work: t.nav.work, cv: t.nav.cv,
    allJobs: t.nav.allJobs, company: t.nav.company, cvBuilder: t.nav.cvBuilder, log: t.nav.log,
  };
}

/** Render the menu: four sections for a signed-in account (header on desktop, tab bar on phones), links for visitors. */
export async function Nav() {
  const [{ user, profile }, { t }] = await Promise.all([getOptionalUser(), getT()]);
  const sections = user && profile?.onboarded
    ? buildSections({
      role: profile.role, hasCompany: hasCompany(profile), labels: sectionLabels(t),
    })
    : [];
  const pub = user ? [] : publicLinks(t);

  return (
    <>
    <header className="no-print sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur-lg">
      <nav
        className={`mx-auto flex h-16 max-w-(--nav-max-width) items-center gap-2 px-4 [--nav-max-width:var(--container-6xl)] sm:px-6 md:h-[4.5rem] lg:gap-3 ${
          user ? "xl:[--nav-max-width:var(--container-7xl)]" : ""
        }`}
        aria-label={t.nav.top}
      >
        <Link href={user ? "/dashboard" : "/"} className="flex min-h-11 shrink-0 items-center gap-2 font-heading text-xl font-bold text-heading">
          <LogoMark />
          <span>
            One<span className="text-accent">ForAll</span>
          </span>
        </Link>
        {user ? <HeaderSections sections={sections} /> : <PublicLinks items={pub} />}
        {user ? (
          <div className="ml-auto hidden shrink-0 items-center gap-2 lg:flex">
            {profile?.onboarded && (
              <>
                <Suspense fallback={<BellPlaceholder />}>
                  <Notifications />
                </Suspense>
                <Link
                  href="/settings"
                  className="flex min-h-11 items-center gap-2 rounded-full py-1 pl-1 pr-2 text-sm font-bold text-muted transition hover:bg-surface-2 hover:text-heading"
                >
                  <Avatar name={profile.full_name || "Me"} size={30} src={avatarUrl(profile.avatar_path)} />
                  <Settings size={15} aria-hidden="true" />
                  <span className="sr-only">{t.common.settings}</span>
                </Link>
              </>
            )}
            {profile?.onboarded && profile.is_admin && (
              // admins only: the pitch deck, full screen over the site; × or Esc comes straight back here
              <Link
                href="/pitch"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-bold text-heading transition hover:border-brand hover:text-brand"
              >
                <Presentation size={15} aria-hidden="true" /> {t.nav.pitch}
              </Link>
            )}
            {profile?.onboarded && profile.is_admin && (
              <Link
                href="/admin"
                className="inline-flex size-11 items-center justify-center rounded-full text-muted transition hover:bg-surface-2 hover:text-heading"
                aria-label={t.nav.admin}
                title={t.nav.admin}
              >
                <ShieldCheck size={18} aria-hidden="true" />
              </Link>
            )}
            {/* signing out is in Settings (the avatar opens it); only an account that has not finished onboarding has no Settings, so it keeps this button */}
            {!profile?.onboarded && (
              <form action={signOut}>
                <button
                  className="inline-flex size-11 items-center justify-center rounded-full text-muted transition hover:bg-surface-2 hover:text-danger"
                  aria-label={t.common.signOut}
                  title={t.common.signOut}
                >
                  <LogOut size={18} aria-hidden="true" />
                </button>
              </form>
            )}
          </div>
        ) : (
          <div className="ml-auto hidden shrink-0 items-center gap-2 md:flex">
            <Link href="/login" className={pillOutline}>
              {t.common.signIn}
            </Link>
            <Link href="/signup" className={pillSolid}>
              {t.jobs.nav.signUp}
            </Link>
          </div>
        )}
        <div className={`ml-auto flex items-center gap-2 ${user ? "lg:hidden" : "md:hidden"}`}>
          {!user && (
            <Link href="/login" className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-bold text-heading hover:text-brand">{t.common.signIn}</Link>
          )}
          {user && profile?.onboarded && (
            <Suspense fallback={<BellPlaceholder />}>
              <Notifications />
            </Suspense>
          )}
          {user && profile?.onboarded && profile.is_admin && (
            <Link href="/pitch" className="flex size-11 items-center justify-center rounded-full text-muted hover:text-heading" aria-label={t.nav.pitch}>
              <Presentation size={18} aria-hidden="true" />
            </Link>
          )}
          {user && profile?.onboarded && profile.is_admin && (
            <Link href="/admin" className="flex size-11 items-center justify-center rounded-full text-muted hover:text-heading" aria-label={t.nav.admin}>
              <ShieldCheck size={18} aria-hidden="true" />
            </Link>
          )}
          {user && profile?.onboarded && (
            <Link href="/settings" className="flex size-11 items-center justify-center rounded-full" aria-label={t.common.settings}>
              <Avatar name={profile.full_name || "Me"} size={32} src={avatarUrl(profile.avatar_path)} />
            </Link>
          )}
          {user && !profile?.onboarded && (
            <form action={signOut}>
              <button className="inline-flex size-11 items-center justify-center rounded-full text-muted hover:text-danger" aria-label={t.common.signOut}>
                <LogOut size={18} aria-hidden="true" />
              </button>
            </form>
          )}
          {!user && (
            <MobileMenu items={pub} label={t.nav.menu} signedIn={false}>
              <Link href="/signup" className={menuLink}>
                <UserPlus size={18} aria-hidden="true" /> {t.jobs.nav.signUp}
              </Link>
            </MobileMenu>
          )}
        </div>
      </nav>
    </header>
    {sections.length > 0 && (
      <>
        <SectionTabs sections={sections} label={t.nav.sectionPages} />
        <BottomTabs sections={sections} label={t.nav.main} />
      </>
    )}
    </>
  );
}
