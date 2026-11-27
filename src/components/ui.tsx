import Link from "next/link";
import type { ReactNode } from "react";

export const btn =
  "inline-flex items-center justify-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-bold text-brand-fg shadow-sm transition hover:brightness-110 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50";
export const btnGhost =
  "inline-flex items-center justify-center gap-2 rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-bold text-heading transition hover:border-brand hover:text-brand disabled:opacity-50";
export const input =
  "w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted/70 focus:border-brand focus:ring-2 focus:ring-brand/25";
export const label = "mb-1 block text-sm font-semibold text-heading";
export const hint = "mt-1 text-xs text-muted";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-border bg-surface p-5 shadow-card ${className}`}>{children}</div>;
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Tag({ children }: { children: ReactNode }) {
  return <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand">{children}</span>;
}

export function ProgressBar({ done, total }: { done: number; total: number }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-muted">
        <span>
          {done} of {total} steps
        </span>
        <span>{pct}%</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-sand-soft" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-linear-to-r from-accent to-accent-2 transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function EmptyState({ title, body, href, cta }: { title: string; body: string; href?: string; cta?: string }) {
  return (
    <Card className="text-center">
      <p className="font-heading text-lg font-bold">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted">{body}</p>
      {href && cta && (
        <Link href={href} className={`${btn} mt-4`}>
          {cta}
        </Link>
      )}
    </Card>
  );
}

/** Three overlapping circles: the three musketeers, in the Sunset Boulevard colours. Decorative. */
export function LogoMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
      <circle cx="11" cy="12" r="8" fill="var(--accent)" />
      <circle cx="21" cy="12" r="8" fill="var(--accent-2)" fillOpacity="0.9" />
      <circle cx="16" cy="20.5" r="8" fill="var(--sand)" fillOpacity="0.9" />
    </svg>
  );
}
