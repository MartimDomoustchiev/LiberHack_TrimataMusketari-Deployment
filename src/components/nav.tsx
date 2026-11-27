import Link from "next/link";
import { LogOut, Settings } from "lucide-react";
import { getOptionalUser } from "@/lib/session";
import { signOut } from "@/app/actions/auth";
import { setLang } from "@/app/actions/lang";
import { Avatar, btn, btnGhost, LogoMark } from "@/components/ui";
import { MobileTabBar, NavLinks, type NavItem } from "@/components/nav-links";
import { getT } from "@/lib/i18n/server";
import type { Dict, Lang } from "@/lib/i18n/dictionaries";

function links(t: Dict): Record<"youth" | "experienced" | "employer", NavItem[]> {
  return {
    youth: [
      { href: "/dashboard", label: t.nav.home, icon: "home" },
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
      { href: "/discover", label: t.nav.findTalent, icon: "discover" },
      { href: "/messages", label: t.nav.messages, icon: "messages" },
      { href: "/billing", label: t.billing.navLabel, icon: "premium" },
    ],
  };
}

/** БГ / EN switch. A plain form, so it works without JavaScript too. */
function LangSwitch({ lang, label }: { lang: Lang; label: string }) {
  return (
    <div className="flex rounded-full border border-border bg-surface p-0.5 text-xs font-bold" role="group" aria-label={label}>
      {(["bg", "en"] as const).map((l) => (
        <form key={l} action={setLang.bind(null, l)}>
          <button
            aria-pressed={lang === l}
            lang={l}
            className={`rounded-full px-2 py-1 transition sm:px-2.5 ${lang === l ? "bg-brand text-brand-fg" : "text-muted hover:text-heading"}`}
          >
            {l === "bg" ? "БГ" : "EN"}
          </button>
        </form>
      ))}
    </div>
  );
}

export async function Nav() {
  const [{ user, profile }, { lang, t }] = await Promise.all([getOptionalUser(), getT()]);
  const items = profile?.onboarded ? [...links(t)[profile.role]] : [];
  if (profile?.is_admin) items.push({ href: "/admin", label: t.nav.admin, icon: "admin" });

  return (
    <>
      <header className="no-print sticky top-0 z-20 border-b border-border/70 bg-background/80 backdrop-blur-lg">
        <nav className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-3 sm:gap-3" aria-label={t.nav.top}>
          <Link href={user ? "/dashboard" : "/"} className="flex items-center gap-2 font-heading text-xl font-bold text-heading">
            <LogoMark />
            <span>
              One<span className="text-brand">ForAll</span>
            </span>
          </Link>
          <NavLinks items={items} />
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <LangSwitch lang={lang} label={t.nav.language} />
            {user ? (
              <>
                {profile?.onboarded && (
                  <Link
                    href="/settings"
                    className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 text-sm font-bold text-muted transition hover:bg-surface-2 hover:text-heading"
                  >
                    <Avatar name={profile.full_name || "Me"} size={30} />
                    <span className="hidden sm:inline">{profile.full_name.split(" ")[0]}</span>
                    <Settings size={15} aria-hidden="true" />
                    <span className="sr-only">{t.common.settings}</span>
                  </Link>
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
                <span className="hidden sm:block">
                  <Link href="/login" className={btnGhost}>
                    {t.common.signIn}
                  </Link>
                </span>
                <Link href="/signup" className={btn.replace("px-5", "px-3.5 sm:px-5")}>
                  {t.common.joinFree}
                </Link>
              </>
            )}
          </div>
        </nav>
      </header>
      <MobileTabBar items={items} label={t.nav.main} />
    </>
  );
}
