"use client";

import Link from "next/link";
import { useId, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import {
  BookOpen, BriefcaseBusiness, CircleUserRound, ClipboardList, House, Info, Menu, MessageCircle, Search, Tag, Users, X,
} from "lucide-react";
import { hidesBottomTabs, sectionForPath, type Section } from "@/lib/sections";
import type { Role } from "@/lib/types";

const ICONS = {
  home: House, messages: MessageCircle, discover: Search, people: Users, internships: BriefcaseBusiness,
  listings: ClipboardList, info: Info, pricing: Tag, employers: BriefcaseBusiness, learn: BookOpen,
  profile: CircleUserRound,
};
export type NavItem = { href: string; label: string; icon: keyof typeof ICONS };
export type SectionItem = NavItem & { section: Section };
type SectionProps = { items: SectionItem[]; role: Role; userId: string };

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

const focus = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand";

export function NavLinks({ items, role, userId }: SectionProps) {
  const current = sectionForPath(usePathname(), role, userId);
  return (
    <div className="hidden flex-1 items-center gap-1 lg:flex">
      {items.map(({ section, href, label, icon }) => {
        const Icon = ICONS[icon];
        const active = section === current;
        return (
          <Link
            key={section}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm font-semibold transition ${focus} ${active ? "bg-brand-soft text-flame-ink" : "text-foreground hover:bg-surface-2 hover:text-heading"}`}
          >
            <Icon size={16} strokeWidth={2.3} aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </div>
  );
}

export function BottomTabs({ items, role, userId, label }: SectionProps & { label: string }) {
  const pathname = usePathname();
  if (hidesBottomTabs(pathname)) return null;
  const current = sectionForPath(pathname, role, userId);

  return (
    <nav aria-label={label} className="bottom-tabs no-print fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
      <div className="mx-auto grid h-16 max-w-2xl grid-cols-5">
        {items.map(({ section, href, label, icon }) => {
          const Icon = ICONS[icon];
          const active = section === current;
          return (
            <Link
              key={section}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-bold sm:text-sm ${focus} ${active ? "text-flame-ink" : "text-muted hover:text-heading"}`}
            >
              <span className={`flex h-7 w-11 items-center justify-center rounded-full ${active ? "bg-brand-soft" : ""}`}>
                <Icon size={21} strokeWidth={active ? 2.6 : 2} aria-hidden="true" />
              </span>
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/** The signed-out phone menu uses a native popover for Escape, outside taps and focus. */
export function MobileMenu({ items, label, children }: { items: NavItem[]; label: string; children: ReactNode }) {
  const pathname = usePathname();
  const id = useId();

  return (
    <div className="group">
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
              <Icon size={18} className="shrink-0" aria-hidden="true" /> {label}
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
    <div className="hidden flex-1 items-center gap-0.5 md:flex lg:gap-2 lg:pl-8">
      {items.map(({ href, label }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-1.5 text-sm transition lg:px-2.5 lg:text-[0.95rem] ${active ? "font-semibold text-heading" : "text-foreground hover:text-heading"}`}
          >
            {label}
          </Link>
        );
      })}
    </div>
  );
}
