"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, Compass, FileText, House } from "lucide-react";
import { activePage, activeSection, hidesTabs, type NavSection, type SectionId } from "@/lib/sections";
import { SlidePill, useSlidePill } from "@/components/slide-pill";

const ICONS: Record<SectionId, typeof House> = {
  home: House, career: Compass, companies: Building2, cv: FileText,
};

/** Desktop (lg+): the sections in the header. A pill slides under the open one (260ms ease-in-out) and its icon pops. */
export function HeaderSections({ sections }: { sections: NavSection[] }) {
  const pathname = usePathname();
  const current = activeSection(pathname, sections);
  const ref = useSlidePill<HTMLDivElement>(current?.id);
  return (
    <div ref={ref} className="slide-nav hidden flex-1 items-center justify-center gap-1 lg:flex" style={{ "--pop": 1.16 } as React.CSSProperties}>
      <SlidePill />
      {sections.map((s) => {
        const Icon = ICONS[s.id];
        const active = current?.id === s.id;
        return (
          <Link key={s.id} href={s.href} aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full px-4 text-[0.95rem] font-bold ${
              active ? "text-brand" : "text-foreground hover:bg-surface-2 hover:text-heading"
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
  const page = section ? activePage(pathname, section) : undefined;
  const hidden = !section || section.pages.length < 2 || hidesTabs(pathname);
  // the key: the open tab, so the pill moves when it changes (the row mounts again when the tabs hide and show)
  const ref = useSlidePill<HTMLDivElement>(hidden ? undefined : `${section.id}:${page?.href ?? ""}`);
  if (hidden) return null;
  return (
    <nav data-section-tabs aria-label={label} className="no-print border-b border-border bg-surface/80">
      <div ref={ref} className="slide-nav slide-nav-ink mx-auto max-w-6xl overflow-x-auto px-4 py-2 [scrollbar-width:none] sm:px-6">
        <SlidePill />
        {/* the row is centred; a row wider than the screen still scrolls from its start, nothing is cut off */}
        <div className="mx-auto flex w-max min-w-full justify-center gap-1">
        {section.pages.map((p) => {
          const active = page?.href === p.href;
          return (
            <Link key={p.href} href={p.href} aria-current={active ? "page" : undefined}
              className={`inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full px-4 text-sm font-bold ${
                active ? "text-surface" : "text-foreground hover:bg-surface-2 hover:text-heading"
              }`}>
              {p.label}
            </Link>
          );
        })}
        </div>
      </div>
    </nav>
  );
}

/** Phones and tablets (below lg): the sections as a bottom tab bar. The pill under the icon slides to the new tab, the icon pops. */
export function BottomTabs({ sections, label }: { sections: NavSection[]; label: string }) {
  const pathname = usePathname();
  const hidden = hidesTabs(pathname);
  const current = activeSection(pathname, sections);
  const ref = useSlidePill<HTMLDivElement>(hidden ? undefined : current?.id);
  if (hidden) return null;
  return (
    <nav data-bottom-tabs aria-label={label}
      className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden">
      <div ref={ref} className="slide-nav mx-auto max-w-lg">
        <SlidePill />
        <ul className="grid" style={{ gridTemplateColumns: `repeat(${sections.length}, minmax(0, 1fr))` }}>
          {sections.map((s) => {
            const Icon = ICONS[s.id];
            const active = current?.id === s.id;
            return (
              <li key={s.id}>
                <Link href={s.href} aria-current={active ? "page" : undefined}
                  className={`flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[0.7rem] font-bold leading-tight ${active ? "text-brand" : "text-muted hover:text-heading"}`}>
                  <span data-pill-target className="flex h-8 w-14 items-center justify-center rounded-full">
                    <Icon size={22} strokeWidth={active ? 2.5 : 2.1} aria-hidden="true" />
                  </span>
                  <span className="w-full truncate text-center">{s.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
