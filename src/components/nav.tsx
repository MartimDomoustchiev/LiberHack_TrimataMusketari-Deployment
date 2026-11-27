import Link from "next/link";
import { getOptionalUser } from "@/lib/session";
import { signOut } from "@/app/actions/auth";
import { btn, btnGhost, LogoMark } from "@/components/ui";

const LINKS = {
  youth: [
    ["/dashboard", "Home"],
    ["/path", "My path"],
    ["/log", "Achievements"],
    ["/cv", "CV"],
    ["/messages", "Messages"],
  ],
  experienced: [
    ["/dashboard", "Home"],
    ["/discover", "Discover youth"],
    ["/log", "Achievements"],
    ["/cv", "CV"],
    ["/messages", "Messages"],
  ],
  employer: [
    ["/dashboard", "Home"],
    ["/discover", "Find talent"],
    ["/messages", "Messages"],
  ],
} as const;

export async function Nav() {
  const { user, profile } = await getOptionalUser();
  const links = profile?.onboarded ? LINKS[profile.role] : [];

  return (
    <header className="no-print sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
      <nav className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
        <Link href={user ? "/dashboard" : "/"} className="flex items-center gap-2 font-heading text-xl font-bold text-heading">
          <LogoMark />
          <span>
            One<span className="text-brand">ForAll</span>
          </span>
        </Link>
        <div className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {links.map(([href, text]) => (
            <Link key={href} href={href} className="font-semibold text-muted transition hover:text-brand">
              {text}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {user ? (
            <>
              {profile?.onboarded && (
                <Link href="/settings" className="text-sm text-muted hover:text-foreground">
                  Settings
                </Link>
              )}
              <form action={signOut}>
                <button className={btnGhost}>Sign out</button>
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
  );
}
