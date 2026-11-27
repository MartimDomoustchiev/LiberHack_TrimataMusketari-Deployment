import Link from "next/link";
import { LogoMark } from "@/components/ui";
import { getT } from "@/lib/i18n/server";
import { getOptionalUser } from "@/lib/session";

const linkClass = "text-sm font-semibold text-foreground transition hover:text-brand";

/** Site-wide footer: a row of main links, then the brand and copyright. */
export async function SiteFooter() {
  const [{ t }, { user }] = await Promise.all([getT(), getOptionalUser()]);
  const F = t.jobs.footer;
  const J = t.jobs;

  const links = [
    { href: "/internships", label: J.nav.internships },
    { href: "/#how", label: J.nav.howItWorks },
    { href: "/employers", label: J.nav.employers },
    { href: "/pricing", label: J.nav.pricing },
    { href: "/privacy", label: F.privacy },
    { href: "/terms", label: F.terms },
  ];

  return (
    <footer className="no-print border-t border-border bg-surface">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <nav aria-label={F.navLabel} className="flex flex-wrap gap-x-8 gap-y-3">
          {links.map((l) => (
            <Link key={l.href} href={l.href} prefetch={false} className={linkClass}>
              {l.label}
            </Link>
          ))}
          {!user && (
            <>
              <Link href="/login" prefetch={false} className={linkClass}>
                {F.signIn}
              </Link>
              <Link href="/signup" prefetch={false} className={linkClass}>
                {J.nav.signUp}
              </Link>
            </>
          )}
        </nav>
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-sm text-muted sm:px-6">
          <span className="flex items-center gap-2">
            <LogoMark size={22} />
            <span>{t.common.appTagline}</span>
          </span>
          <span>{F.copyright}</span>
        </div>
      </div>
    </footer>
  );
}
