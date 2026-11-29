"use client"; // Error boundaries must be Client Components

import { useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { btn, btnGhost } from "@/components/ui";
import { DICTS, type Lang } from "@/lib/i18n/dictionaries";

/** The logo's three circles, one of which has fallen out of its place: it bobs below the dashed spot it came from. */
function BrokenMark() {
  return (
    <svg viewBox="0 0 96 116" width="132" height="160" aria-hidden="true" className="overflow-visible">
      <circle className="breathe-a" cx="33" cy="30" r="24" fill="var(--accent)" />
      <circle className="breathe-b" cx="63" cy="30" r="24" fill="var(--lagoon)" fillOpacity="0.9" />
      <circle className="ghost-dash" cx="48" cy="55.5" r="22" fill="none" stroke="var(--line-accent)" strokeWidth="2" strokeLinecap="round" />
      <ellipse className="fallen-shadow" cx="72" cy="112" rx="19" ry="3.5" fill="var(--heading)" />
      <g className="fallen">
        <circle cx="72" cy="86" r="22" fill="var(--sand)" fillOpacity="0.92" />
        <path d="M63 82l6 4-6 4M81 82l-6 4 6 4" fill="none" stroke="var(--on-sand)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  // The page language is on <html lang>. The server snapshot is Bulgarian, the default.
  const lang = useSyncExternalStore(
    () => () => {},
    (): Lang => (document.documentElement.lang === "en" ? "en" : "bg"),
    (): Lang => "bg",
  );
  useEffect(() => {
    console.error(error);
  }, [error]);
  const t = DICTS[lang];

  return (
    <div className="scene mx-auto flex max-w-md flex-col items-center py-16 text-center">
      <span aria-hidden="true" className="scene-orb scene-orb-a right-4 top-12 size-24 bg-accent/15 blur-sm" />
      <span aria-hidden="true" className="scene-orb scene-orb-b left-2 top-40 size-16 bg-lagoon/15 blur-sm" />
      <div className="scale-in"><BrokenMark /></div>
      <h1 className="rise mt-4 text-3xl font-bold" style={{ "--i": 1 } as React.CSSProperties}>{t.error.title}</h1>
      <p className="rise mt-2 text-muted" style={{ "--i": 2 } as React.CSSProperties}>{t.error.body}</p>
      <div className="rise mt-8 flex flex-wrap justify-center gap-3" style={{ "--i": 3 } as React.CSSProperties}>
        <button type="button" onClick={() => retry()} className={btn}>
          <span className="retry-icon"><RotateCcw size={16} aria-hidden="true" /></span> {t.common.tryAgain}
        </button>
        <Link href="/dashboard" className={btnGhost}>
          {t.error.home}
        </Link>
      </div>
    </div>
  );
}
