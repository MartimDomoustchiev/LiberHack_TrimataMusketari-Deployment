import Link from "next/link";
import { LogoMark } from "@/components/ui";
import { getT } from "@/lib/i18n/server";
import { getOptionalUser } from "@/lib/session";
import { CATEGORIES, CITIES } from "@/lib/listings";

const colTitle = "eyebrow mb-4 text-heading";
const colLink = "block py-1.5 text-sm text-muted transition hover:text-brand";

/** Site-wide footer: internships by field and city, product links, support. */
export async function SiteFooter() {
  const [{ t }, { user, profile }] = await Promise.all([getT(), getOptionalUser()]);
  const J = t.jobs;
  const F = J.footer;
  return (
    <footer className="no-print border-t border-border bg-surface">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-8 px-4 py-12 sm:px-6 md:grid-cols-4">
        <nav aria-label={F.byField}>
          <p className={colTitle}>{F.byField}</p>
          {CATEGORIES.slice(0, 8).map((c) => (
            <Link key={c} href={`/internships?category=${c}`} className={colLink}>
              {J.categories[c]}
            </Link>
          ))}
          <Link href="/internships" className={`${colLink} font-bold text-heading`}>
            {F.allFields} →
          </Link>
        </nav>
        <nav aria-label={F.byCity}>
          <p className={colTitle}>{F.byCity}</p>
          {CITIES.map((c) => (
            <Link key={c} href={`/internships?city=${encodeURIComponent(c)}`} className={colLink}>
              {c}
            </Link>
          ))}
          <Link href="/internships?remote=1" className={colLink}>
            {J.remoteCity}
          </Link>
        </nav>
        <nav aria-label={F.product}>
          <p className={colTitle}>{F.product}</p>
          <Link href="/#how" className={colLink}>{F.howItWorks}</Link>
          <Link href="/internships" className={colLink}>{J.nav.internships}</Link>
          <Link href="/path" className={colLink}>{F.careerPath}</Link>
          <Link href="/cv" className={colLink}>{F.cvBuilder}</Link>
          <Link href="/network" className={colLink}>{F.network}</Link>
          <Link href="/employers" className={colLink}>{J.nav.employers}</Link>
          <Link href="/pricing" className={colLink}>{J.nav.pricing}</Link>
        </nav>
        <nav aria-label={F.support}>
          <p className={colTitle}>{F.support}</p>
          {!user && <Link href="/login" className={colLink}>{F.signIn}</Link>}
          <Link href="/settings" className={colLink}>{F.settings}</Link>
          {profile?.role === "employer" ? (
            <>
              <Link href="/listings" className={colLink}>{J.nav.listings}</Link>
              <Link href="/billing" className={colLink}>{F.billing}</Link>
            </>
          ) : (
            <Link href="/applications" className={colLink}>{J.myApplications}</Link>
          )}
        </nav>
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-sm text-muted sm:px-6">
          <span className="flex items-center gap-2">
            <LogoMark size={22} />
            <span className="font-heading font-bold text-heading">OneForAll</span>
            <span aria-hidden="true">·</span>
            <span>{t.common.appTagline}</span>
          </span>
          <span>© 2026 OneForAll. {F.rights}</span>
        </div>
      </div>
    </footer>
  );
}
