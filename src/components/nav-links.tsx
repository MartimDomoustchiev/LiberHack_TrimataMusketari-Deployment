"use client";

import Link from "next/link";
import { useId, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import {
  Award, BookOpen, BriefcaseBusiness, ClipboardList, Compass, Crown, FileText, House, Info, Menu,
  MessageCircle, Mic, Route, Search, ShieldCheck, Tag, Telescope, Users, X,
} from "lucide-react";

const ICONS = {
  home: House, path: Route, log: Award, cv: FileText, messages: MessageCircle, discover: Search,
  youth: Telescope, admin: ShieldCheck, premium: Crown, network: Users, internships: BriefcaseBusiness,
  listings: ClipboardList, info: Info, pricing: Tag, employers: BriefcaseBusiness,
  learn: BookOpen, interview: Mic, career: Compass,
};
export type NavIcon = keyof typeof ICONS;
export type NavItem = { href: string; label: string; icon: NavIcon };

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

/** Desktop: pill links in the header. */
export function NavLinks({ items, compact = false }: { items: NavItem[]; compact?: boolean }) {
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
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-sm font-semibold transition xl:px-3 ${
                active ? "bg-brand-soft text-flame-ink" : "text-foreground hover:bg-surface-2 hover:text-heading"
              }`}
            >
              <Icon size={16} strokeWidth={2.3} aria-hidden="true" />
              <span className={compact ? "sr-only" : "sr-only xl:not-sr-only"}>{label}</span>
            </Link>
          );
      })}
    </div>
  );
}

/** The native popover handles Escape, outside taps and keyboard focus. */
export function MobileMenu({ items, label, children }: { items: NavItem[]; label: string; children: ReactNode }) {
  const pathname = usePathname();
  const id = useId();

  return (
    <div className="group md:hidden">
      <button
        type="button"
        popoverTarget={id}
        aria-label={label}
        className="flex size-11 items-center justify-center rounded-full border border-border bg-surface text-heading"
      >
        <Menu size={20} className="group-has-[:popover-open]:hidden" aria-hidden="true" />
        <X size={20} className="hidden group-has-[:popover-open]:block" aria-hidden="true" />
      </button>
      <div
        id={id}
        popover="auto"
        role="group"
        aria-label={label}
        className="menu-pop fixed inset-auto right-3 top-16 m-0 max-h-[calc(100dvh-5rem)] w-72 max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-surface p-2 text-heading shadow-lift md:hidden"
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("a")) event.currentTarget.hidePopover();
        }}
        onSubmit={(event) => event.currentTarget.hidePopover()}
      >
        {items.map(({ href, label, icon }) => {
          const Icon = ICONS[icon];
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-bold ${active ? "bg-brand-soft text-flame-ink" : "hover:bg-surface-2"}`}
            >
              <Icon size={18} aria-hidden="true" /> {label}
            </Link>
          );
        })}
        {children}
      </div>
    </div>
  );
}

/** Signed-out desktop header: plain text links, like a classic job board. */
export function PublicLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <div className="hidden flex-1 items-center gap-1 pl-4 md:flex lg:gap-2 lg:pl-8">
      {items.map(({ href, label }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`whitespace-nowrap rounded-lg px-2.5 py-2 text-[0.95rem] transition ${active ? "font-semibold text-heading" : "text-foreground hover:text-heading"}`}
          >
            {label}
          </Link>
        );
      })}
    </div>
  );
}
