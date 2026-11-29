import Link from "next/link";
import type { ComponentType, ReactNode, SVGProps } from "react";
import type { Dict } from "@/lib/i18n/dictionaries";

export type IconType = ComponentType<SVGProps<SVGSVGElement> & { size?: number | string; strokeWidth?: number | string }>;

/* ------------------------------------------------------------------ class helpers */
export const btn =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-bold text-brand-fg transition active:scale-[.97] motion-reduce:active:scale-100 hover:brightness-110 active:brightness-95 disabled:cursor-not-allowed disabled:opacity-50";
export const btnGhost =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-bold text-heading transition active:scale-[.97] motion-reduce:active:scale-100 hover:border-heading/40 hover:bg-surface-2 disabled:opacity-50";
export const btnSoft =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-brand-soft px-3.5 py-1.5 text-xs font-bold text-flame-ink transition active:scale-[.97] motion-reduce:active:scale-100 hover:brightness-95";
/** Round icon-only button (save, share). */
export const roundIcon =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-heading transition active:scale-[.97] motion-reduce:active:scale-100 hover:border-heading/40 disabled:opacity-50";
/** Big call to action (hero, closing band). */
export const btnLg =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand px-6 py-3 text-base font-bold text-brand-fg transition active:scale-[.97] motion-reduce:active:scale-100 hover:brightness-110 active:brightness-95 sm:min-h-14 sm:px-7 sm:text-lg";
/** Filter chip (link or button); pass `on` for the selected look. */
export function chip(on = false) {
  return `inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition active:scale-[.97] motion-reduce:active:scale-100 ${
    on ? "border-accent bg-brand-soft text-flame-ink" : "border-border bg-surface text-heading hover:border-heading/40"
  }`;
}
export const iconBtn =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-surface-2 hover:text-heading disabled:opacity-30 lg:size-10";
/** Tap area for standalone text links. */
export const textLink = "inline-flex min-h-10 min-w-10 items-center";
export const input =
  "min-h-11 w-full rounded-xl border border-border bg-surface-2 px-3.5 py-2.5 text-base text-foreground outline-none transition placeholder:text-muted/70 focus:border-brand focus:bg-surface focus:ring-4 focus:ring-brand/15 lg:text-sm [&:is(select)]:h-11 [&:is(select)]:py-0";
export const label = "mb-1.5 block text-sm font-bold text-heading";
export const hint = "mt-1 text-xs text-muted";

/* ------------------------------------------------------------------ tones */
export type Tone = "flame" | "lagoon" | "sun" | "peach" | "night";
export const TONES: Tone[] = ["flame", "lagoon", "sun", "peach", "night"];

const TONE_CLASSES: Record<Tone, { soft: string; ink: string; solid: string; ring: string }> = {
  flame: { soft: "bg-flame-soft", ink: "text-flame-ink", solid: "bg-flame", ring: "ring-flame/30" },
  lagoon: { soft: "bg-lagoon-soft", ink: "text-lagoon-ink", solid: "bg-lagoon", ring: "ring-lagoon/30" },
  sun: { soft: "bg-sun-soft", ink: "text-sun-ink", solid: "bg-sun", ring: "ring-sun/40" },
  peach: { soft: "bg-peach-soft", ink: "text-peach-ink", solid: "bg-peach", ring: "ring-peach/30" },
  night: { soft: "bg-night-soft", ink: "text-night-ink", solid: "bg-night", ring: "ring-night/30" },
};

/** Stable colour for a piece of text (skills, names), so the same skill is always the same colour. */
export function toneFor(text: string): Tone {
  let h = 0;
  for (const ch of text.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length];
}

/* ------------------------------------------------------------------ building blocks */
/** `interactive` is for a card that opens something: it lifts toward you on hover and presses back on tap. */
export function Card({ children, className = "", interactive = false }: { children: ReactNode; className?: string; interactive?: boolean }) {
  return <div className={`rounded-2xl border border-border bg-surface p-4 shadow-card sm:p-6 ${interactive ? "lift" : ""} ${className}`}>{children}</div>;
}

/** A grey block in the exact size of what is loading (give it width and height), with one shimmer band. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`skeleton ${className}`} />;
}

export function IconTile({ icon: Icon, tone = "flame", size = "md" }: { icon: IconType; tone?: Tone; size?: "sm" | "md" | "lg" }) {
  const box = size === "lg" ? "h-14 w-14 rounded-2xl" : size === "sm" ? "h-8 w-8 rounded-xl" : "h-11 w-11 rounded-2xl";
  const px = size === "lg" ? 26 : size === "sm" ? 16 : 21;
  const t = TONE_CLASSES[tone];
  return (
    <span className={`inline-flex shrink-0 items-center justify-center ${box} ${t.soft} ${t.ink}`} aria-hidden="true">
      <Icon size={px} strokeWidth={2.2} />
    </span>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
  icon,
  tone = "flame",
  as: Heading = "h1",
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  icon?: IconType;
  tone?: Tone;
  /** Use "h2" when the page already has an h1 (the look stays the same). */
  as?: "h1" | "h2";
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-7">
      <div className="flex min-w-0 items-start gap-3 sm:gap-4">
        {icon && (
          <>
            <span className="sm:hidden">
              <IconTile icon={icon} tone={tone} size="md" />
            </span>
            <span className="hidden sm:block">
              <IconTile icon={icon} tone={tone} size="lg" />
            </span>
          </>
        )}
        <div className="min-w-0">
          <Heading className="text-[1.75rem] leading-tight font-bold sm:text-4xl">{title}</Heading>
          {subtitle && <p className="mt-1.5 max-w-2xl text-[0.95rem] text-muted sm:text-base">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

/** Skill / label chip. Colour follows the text unless a tone is given. */
export function Tag({ children, tone }: { children: ReactNode; tone?: Tone }) {
  const t = TONE_CLASSES[tone ?? (typeof children === "string" ? toneFor(children) : "flame")];
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${t.soft} ${t.ink}`}>{children}</span>;
}

export function ProgressBar({ done, total, t }: { done: number; total: number; t: Dict }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-xs font-semibold text-muted">
        <span>{t.progress.steps(done, total)}</span>
        <span className="text-brand">{pct}%</span>
      </div>
      <div
        className="h-3 overflow-hidden rounded-full bg-sand-soft"
        role="progressbar"
        aria-label={t.progress.aria(done, total)}
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="grow-x h-full rounded-full bg-linear-to-r from-accent via-accent-2 to-sand transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Round progress indicator (decorative; the number is also shown as text). */
export function ProgressRing({ pct, size = 64, label }: { pct: number; size?: number; label?: string }) {
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label ?? `${pct}% done`}>
      <div
        className="absolute inset-0 rounded-full"
        style={{ background: `conic-gradient(var(--accent) 0%, var(--accent-2) ${pct / 2}%, var(--sand) ${pct}%, var(--sand-soft) ${pct}% 100%)` }}
      />
      <div className="absolute inset-[6px] flex items-center justify-center rounded-full bg-surface">
        <span className="font-heading text-sm font-bold text-heading">{pct}%</span>
      </div>
    </div>
  );
}

export function StatTile({ icon, tone, value, label, href }: { icon: IconType; tone: Tone; value: ReactNode; label: string; href?: string }) {
  const body = (
    <div className={`flex h-full items-center gap-3 rounded-2xl border border-border bg-surface p-4 shadow-card transition ${href ? "lift hover:border-heading/30" : ""}`}>
      <IconTile icon={icon} tone={tone} />
      <div className="min-w-0">
        <p className="font-heading text-2xl font-bold leading-none text-heading">{value}</p>
        <p className="mt-1 text-xs font-semibold wrap-anywhere text-muted">{label}</p>
      </div>
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full">
      {body}
    </Link>
  ) : (
    body
  );
}

// White initials meet AA even at the smallest avatar size.
const AVATAR_GRADIENTS = [
  "from-[#5a2c1a] to-[#7a3e26]",
  "from-[#0c3a94] to-[#0c45b0]",
  "from-[#2a1a12] to-[#5a2c1a]",
  "from-[#142951] to-[#254e91]",
  "from-[#145334] to-[#1f7a45]",
];

/**
 * Profile photo when there is one, otherwise initials on a stable gradient.
 * Decorative: the name is always shown next to it.
 */
export function Avatar({ name, size = 44, src }: { name: string; size?: number; src?: string | null }) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- user photos come from our own storage bucket; next/image would need a remote pattern
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        aria-hidden="true"
        className="shrink-0 rounded-full object-cover shadow-card"
        style={{ width: size, height: size }}
      />
    );
  }
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join("") || "?";
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-linear-to-br font-heading font-bold text-white shadow-card ${AVATAR_GRADIENTS[h % AVATAR_GRADIENTS.length]}`}
      style={{ width: size, height: size, fontSize: `max(0.75rem, ${size * 0.38}px)` }}
    >
      {initials}
    </span>
  );
}

export function EmptyState({ title, body, href, cta, icon, tone = "sun" }: { title: string; body?: string; href?: string; cta?: string; icon?: IconType; tone?: Tone }) {
  return (
    <Card className="flex flex-col items-center py-10 text-center">
      {icon && <span className="scale-in inline-flex"><IconTile icon={icon} tone={tone} size="lg" /></span>}
      <p className="mt-3 font-heading text-xl font-bold text-heading">{title}</p>
      {body && <p className="mx-auto mt-1 max-w-md text-sm text-muted">{body}</p>}
      {href && cta && (
        <Link href={href} className={`${btn} mt-5`}>
          {cta}
        </Link>
      )}
    </Card>
  );
}

/** Three overlapping circles: the three musketeers, in the theme colours. Decorative. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
      <circle cx="11" cy="12" r="8" fill="var(--accent)" />
      <circle cx="21" cy="12" r="8" fill="var(--lagoon)" fillOpacity="0.9" />
      <circle cx="16" cy="20.5" r="8" fill="var(--sand)" fillOpacity="0.92" />
    </svg>
  );
}
