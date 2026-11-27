"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Award, Crown, FileText, House, MessageCircle, Route, Search, ShieldCheck, Telescope, Users } from "lucide-react";

const ICONS = { home: House, path: Route, log: Award, cv: FileText, messages: MessageCircle, discover: Search, youth: Telescope, admin: ShieldCheck, premium: Crown, network: Users };
export type NavIcon = keyof typeof ICONS;
export type NavItem = { href: string; label: string; icon: NavIcon };

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

/** Desktop: pill links in the header. */
export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  if (items.length === 0) return null;

  return (
    <div className="hidden flex-1 items-center gap-0.5 md:flex">
        {items.map(({ href, label, icon }) => {
          const Icon = ICONS[icon];
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              title={label}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-sm font-bold transition xl:px-3 ${
                active ? "bg-brand-soft text-brand" : "text-muted hover:bg-surface-2 hover:text-heading"
              }`}
            >
              <Icon size={16} strokeWidth={2.3} aria-hidden="true" />
              {/* icons only below 1280px (title shows the name), labels from xl up */}
              <span className="sr-only xl:not-sr-only">{label}</span>
            </Link>
          );
      })}
    </div>
  );
}

/**
 * Phone: a fixed bottom tab bar. Rendered outside the header, because the header's
 * backdrop blur would otherwise become the containing block for position: fixed.
 */
export function MobileTabBar({ items, label }: { items: NavItem[]; label: string }) {
  const pathname = usePathname();
  if (items.length === 0) return null;

  return (
      <div
        className="no-print fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-1.5 backdrop-blur md:hidden"
        aria-label={label}
        role="navigation"
      >
        <div className="mx-auto flex max-w-md justify-around">
          {items.map(({ href, label, icon }) => {
            const Icon = ICONS[icon];
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-w-14 flex-col items-center gap-0.5 rounded-2xl px-2 py-1 text-[11px] font-bold transition ${
                  active ? "text-brand" : "text-muted"
                }`}
              >
                <span className={`flex h-8 w-12 items-center justify-center rounded-full ${active ? "bg-brand-soft" : ""}`}>
                  <Icon size={20} strokeWidth={2.3} aria-hidden="true" />
                </span>
                {label}
              </Link>
            );
          })}
        </div>
      </div>
  );
}
