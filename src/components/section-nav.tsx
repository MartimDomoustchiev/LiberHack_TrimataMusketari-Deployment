"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BriefcaseBusiness, House, MessageCircle, Route, UserRound } from "lucide-react";
import { activePage, activeSection, hidesTabs, type NavSection, type SectionId } from "@/lib/sections";

const ICONS: Record<SectionId, typeof House> = {
  home: House, path: Route, work: BriefcaseBusiness, messages: MessageCircle, profile: UserRound,
};

/** Desktop (lg+): the five sections in the header. */
export function HeaderSections({ sections }: { sections: NavSection[] }) {
  const pathname = usePathname();
  const current = activeSection(pathname, sections);
  return (
    <div className="hidden flex-1 items-center justify-center gap-1 lg:flex">
      {sections.map((s) => {
        const Icon = ICONS[s.id];
        const active = current?.id === s.id;
        return (
          <Link key={s.id} href={s.href} aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[0.95rem] font-bold transition ${
              active ? "bg-brand-soft text-brand" : "text-foreground hover:bg-surface-2 hover:text-heading"
            }`}>
            <Icon size={18} strokeWidth={2.3} aria-hidden="true" />
            {s.label}
          </Link>
        );
      })}
    </div>
  );
}

/** Under the header: the pages of the open section, when it has more than one. Scrolls sideways on a phone. */
export function SectionTabs({ sections, label }: { sections: NavSection[]; label: string }) {
  const pathname = usePathname();
  const section = activeSection(pathname, sections);
  if (!section || section.pages.length < 2 || hidesTabs(pathname)) return null;
  const page = activePage(pathname, section);
  return (
    <nav data-section-tabs aria-label={label} className="no-print border-b border-border bg-surface/80">
      <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 py-2 [scrollbar-width:none] sm:px-6">
        {section.pages.map((p) => {
          const active = page?.href === p.href;
          return (
            <Link key={p.href} href={p.href} aria-current={active ? "page" : undefined}
              className={`inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full px-4 text-sm font-bold transition ${
                active ? "bg-heading text-surface" : "text-foreground hover:bg-surface-2 hover:text-heading"
              }`}>
              {p.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/** Phones and tablets (below lg): the five sections as a bottom tab bar. */
export function BottomTabs({ sections, label }: { sections: NavSection[]; label: string }) {
  const pathname = usePathname();
  if (hidesTabs(pathname)) return null;
  const current = activeSection(pathname, sections);
  return (
    <nav data-bottom-tabs aria-label={label}
      className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden">
      <ul className="mx-auto grid max-w-lg" style={{ gridTemplateColumns: `repeat(${sections.length}, minmax(0, 1fr))` }}>
        {sections.map((s) => {
          const Icon = ICONS[s.id];
          const active = current?.id === s.id;
          return (
            <li key={s.id}>
              <Link href={s.href} aria-current={active ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[0.7rem] font-bold leading-tight ${active ? "text-brand" : "text-muted hover:text-heading"}`}>
                <span className={`flex h-8 w-14 items-center justify-center rounded-full transition ${active ? "bg-brand-soft" : ""}`}>
                  <Icon size={22} strokeWidth={active ? 2.5 : 2.1} aria-hidden="true" />
                </span>
                <span className="w-full truncate text-center">{s.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
