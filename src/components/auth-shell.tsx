import type { ReactNode } from "react";
import { Award, FileText, Route, Search } from "lucide-react";
import { AuthScene } from "@/components/auth-scene";
import { LogoMark } from "@/components/ui";
import { getT } from "@/lib/i18n/server";
import "@/styles/auth.css";

const ICONS = [Route, Award, FileText, Search];

/** The little career path drawn at the bottom of the story panel: it draws itself, each stop pops, the last one pulses. */
function RouteArt() {
  const stops: [number, number][] = [[14, 100], [96, 56], [190, 76], [262, 28]];
  const d = "M14 100 C 52 100, 60 56, 96 56 S 156 76, 190 76 S 236 28, 262 28";
  return (
    <svg className="pointer-events-none absolute bottom-6 left-8 h-auto w-[calc(100%-4rem)] text-[#f6ece1] opacity-70" viewBox="0 0 280 120" fill="none" aria-hidden="true">
      <path d={d} stroke="currentColor" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" className="as-route-ghost" />
      <path d={d} stroke="#dfbfa0" strokeWidth="3" strokeLinecap="round" pathLength={1} className="as-route" />
      {stops.map(([x, y], i) => (
        <g key={i} className="as-node" style={{ ["--i" as string]: i }}>
          <circle className={i === stops.length - 1 ? "as-flag" : undefined} cx={x} cy={y} r={i === stops.length - 1 ? 8 : 6} fill={i === stops.length - 1 ? "#dfbfa0" : "#5a2c1a"} stroke="#dfbfa0" strokeWidth="3" />
        </g>
      ))}
    </svg>
  );
}

/** Two-column layout for sign-in and sign-up: colourful story panel + form. */
export async function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const { t } = await getT();
  return (
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-2xl border border-border bg-surface shadow-card md:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-ink-band p-10 md:block">
        <AuthScene />
        <RouteArt />
        <div className="relative [--accent:#a16d54] [--lagoon:#f6ece1] [--sand:#dfbfa0]">
          <LogoMark size={44} />
          <p className="as-li mt-6 font-heading text-4xl font-bold leading-tight text-white">{t.auth.shellTitle}</p>
          <ul className="mt-8 space-y-4">
            {t.auth.points.map((text, i) => {
              const Icon = ICONS[i % ICONS.length];
              return (
                <li key={text} className="as-li flex items-center gap-3 text-[#f6ece1]" style={{ ["--i" as string]: i + 1 }}>
                  <span className="as-li-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#f6ece1]" style={{ ["--i" as string]: i + 1 }} aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  {text}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <div className="stagger p-6 sm:p-10">
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="mb-6 mt-1 text-muted">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}
