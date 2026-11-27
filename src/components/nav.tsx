import Link from "next/link";
import { LogOut, Settings } from "lucide-react";
import { getOptionalUser } from "@/lib/session";
import { signOut } from "@/app/actions/auth";
import { Avatar, btn, btnGhost, LogoMark } from "@/components/ui";
import { MobileTabBar, NavLinks, type NavItem } from "@/components/nav-links";

const LINKS: Record<"youth" | "experienced" | "employer", NavItem[]> = {
  youth: [
    { href: "/dashboard", label: "Home", icon: "home" },
    { href: "/path", label: "My path", icon: "path" },
    { href: "/log", label: "Achievements", icon: "log" },
    { href: "/cv", label: "CV", icon: "cv" },
    { href: "/messages", label: "Messages", icon: "messages" },
  ],
  experienced: [
    { href: "/dashboard", label: "Home", icon: "home" },
    { href: "/discover", label: "Discover youth", icon: "youth" },
    { href: "/log", label: "Achievements", icon: "log" },
    { href: "/cv", label: "CV", icon: "cv" },
    { href: "/messages", label: "Messages", icon: "messages" },
  ],
  employer: [
    { href: "/dashboard", label: "Home", icon: "home" },
    { href: "/discover", label: "Find talent", icon: "discover" },
    { href: "/messages", label: "Messages", icon: "messages" },
  ],
};

export async function Nav() {
  const { user, profile } = await getOptionalUser();
  const links = profile?.onboarded ? LINKS[profile.role] : [];

  return (
    <>
    <header className="no-print sticky top-0 z-20 border-b border-border/70 bg-background/80 backdrop-blur-lg">
      <nav className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3" aria-label="Top">
        <Link href={user ? "/dashboard" : "/"} className="flex items-center gap-2 font-heading text-xl font-bold text-heading">
          <LogoMark />
          <span>
            One<span className="text-brand">ForAll</span>
          </span>
        </Link>
        <NavLinks items={links} />
        <div className="ml-auto flex items-center gap-2">
          {user ? (
            <>
              {profile?.onboarded && (
                <Link href="/settings" className="flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm font-bold text-muted transition hover:bg-surface-2 hover:text-heading">
                  <Avatar name={profile.full_name || "Me"} size={30} />
                  <span className="hidden sm:inline">{profile.full_name.split(" ")[0]}</span>
                  <Settings size={15} aria-hidden="true" />
                  <span className="sr-only">Settings</span>
                </Link>
              )}
              <form action={signOut}>
                <button className="inline-flex h-9 w-9 items-center justify-center rounded-full text-muted transition hover:bg-surface-2 hover:text-danger" aria-label="Sign out" title="Sign out">
                  <LogOut size={18} aria-hidden="true" />
                </button>
              </form>
            </>
          ) : (
            <>
              <Link href="/login" className={btnGhost}>
                Sign in
              </Link>
              <Link href="/signup" className={btn}>
                Join free
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
    <MobileTabBar items={links} />
    </>
  );
}
