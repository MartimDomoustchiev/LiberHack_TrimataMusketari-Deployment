"use client";

import Link from "next/link";
import { useId, type ReactElement, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import {
  Award, BookOpen, BriefcaseBusiness, ChevronDown, ClipboardList, Compass, Crown, FileText, House, Info, Menu,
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
export function NavLinks({ items, moreLabel }: { items: NavItem[]; moreLabel: string }) {
  const pathname = usePathname();
  if (items.length === 0) return null;
  const visibleCount = items.length <= 5 ? items.length : 3;
  // Eight links plus More fit the 1280px header with the Bulgarian labels and fallback font.
  const wideVisibleCount = 8;
  const overflow = items.slice(visibleCount);
  const wideOverflow = items.slice(wideVisibleCount);
  const overflowActive = overflow.some(({ href }) => isActive(pathname, href));
  const wideOverflowActive = wideOverflow.some(({ href }) => isActive(pathname, href));
  const moreColor = wideOverflowActive
    ? "bg-brand-soft text-flame-ink"
    : overflowActive
      ? "bg-brand-soft text-flame-ink xl:bg-transparent xl:text-heading xl:hover:bg-surface-2"
      : "text-heading hover:bg-surface-2";

  return (
    <div className="hidden flex-1 items-center gap-0.5 lg:flex">
      {items.slice(0, wideVisibleCount).map(({ href, label, icon }, index) => {
        const Icon = ICONS[icon];
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-sm font-semibold transition xl:px-2 ${
              index < visibleCount ? "inline-flex" : "hidden xl:inline-flex"
            } ${active ? "bg-brand-soft text-flame-ink" : "text-foreground hover:bg-surface-2 hover:text-heading"}`}
          >
            <Icon size={16} strokeWidth={2.3} aria-hidden="true" />
            {label}
          </Link>
        );
      })}
      {overflow.length > 0 && (
        <div className={wideOverflow.length === 0 ? "xl:hidden" : undefined}>
          <NavPopover
            items={overflow}
            hideAtXlCount={wideVisibleCount - visibleCount}
            label={moreLabel}
            trigger={<>{moreLabel} <ChevronDown size={16} aria-hidden="true" /></>}
            buttonClass={`nav-more-trigger inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm font-semibold transition ${moreColor}`}
            panelClass="nav-more-panel max-lg:hidden"
          />
        </div>
      )}
    </div>
  );
}

export function MobileMenu({ items, label, signedIn, children }: { items: NavItem[]; label: string; signedIn: boolean; children: ReactNode }) {
  return (
    <NavPopover
      items={items}
      label={label}
      trigger={
        <>
          <Menu size={20} className="group-has-[:popover-open]:hidden" aria-hidden="true" />
          <X size={20} className="hidden group-has-[:popover-open]:block" aria-hidden="true" />
        </>
      }
      buttonClass="flex size-11 items-center justify-center rounded-full border border-border bg-surface text-heading"
      panelClass={signedIn ? "lg:hidden" : "md:hidden"}
    >
      {children}
    </NavPopover>
  );
}

/** The native popover handles Escape, outside taps and keyboard focus. */
function NavPopover({ items, label, trigger, buttonClass, panelClass = "", hideAtXlCount = 0, children }: {
  items: NavItem[];
  label: string;
  trigger: ReactElement;
  buttonClass: string;
  panelClass?: string;
  hideAtXlCount?: number;
  children?: ReactNode;
}) {
  const pathname = usePathname();
  const id = useId();

  return (
    <div className="group">
      <button
        type="button"
        popoverTarget={id}
        aria-label={label}
        className={buttonClass}
      >
        {trigger}
      </button>
      <div
        id={id}
        popover="auto"
        role="group"
        aria-label={label}
        className={`menu-pop fixed inset-auto right-3 top-16 m-0 max-h-[calc(100dvh-5rem)] w-72 max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-surface p-2 text-heading shadow-lift md:top-18 ${panelClass}`}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("a")) event.currentTarget.hidePopover();
        }}
        onSubmit={(event) => event.currentTarget.hidePopover()}
      >
        {items.map(({ href, label, icon }, index) => {
          const Icon = ICONS[icon];
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-bold ${index < hideAtXlCount ? "xl:hidden" : ""} ${active ? "bg-brand-soft text-flame-ink" : "hover:bg-surface-2"}`}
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
