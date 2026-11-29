import Link from "next/link";
import { btn, btnGhost } from "@/components/ui";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.notFound };
}

/** The compass that stands in for the 0 of "404": its needle keeps looking for north, the whole thing bobs gently. */
function LostCompass() {
  return (
    <svg viewBox="0 0 100 100" width="112" height="112" aria-hidden="true" className="compass-bob shrink-0">
      <circle cx="50" cy="50" r="44" fill="var(--surface)" stroke="var(--brand)" strokeWidth="5" />
      <circle cx="50" cy="50" r="35" fill="none" stroke="var(--border)" strokeWidth="2" strokeDasharray="1.2 5.4" />
      <path d="M50 10v7M50 83v7M10 50h7M83 50h7" stroke="var(--muted)" strokeWidth="3" strokeLinecap="round" />
      <g className="compass-needle">
        <path d="M50 20 58 50H42Z" fill="var(--accent)" />
        <path d="M50 80 58 50H42Z" fill="var(--sand)" />
      </g>
      <circle cx="50" cy="50" r="5" fill="var(--heading)" />
    </svg>
  );
}

export default async function NotFound() {
  const { t } = await getT();
  return (
    <div className="scene mx-auto flex max-w-md flex-col items-center py-16 text-center">
      {/* three slow circles from the logo drift behind the number; they never touch the text */}
      <span aria-hidden="true" className="scene-orb scene-orb-a left-2 top-8 size-20 bg-accent/20 blur-sm" />
      <span aria-hidden="true" className="scene-orb scene-orb-b right-0 top-24 size-24 bg-lagoon/20 blur-sm" />
      <span aria-hidden="true" className="scene-orb scene-orb-b bottom-16 left-1/3 size-16 bg-sand/40 blur-sm" />
      <p className="flex items-center justify-center gap-2 font-heading text-[6.5rem] leading-none font-bold sm:text-[7.5rem]">
        <span className="sr-only">404</span>
        <span aria-hidden="true" className="text-gradient rise">4</span>
        <span className="scale-in" style={{ "--i": 2 } as React.CSSProperties}><LostCompass /></span>
        <span aria-hidden="true" className="text-gradient rise" style={{ "--i": 1 } as React.CSSProperties}>4</span>
      </p>
      <h1 className="rise mt-4 text-3xl font-bold" style={{ "--i": 3 } as React.CSSProperties}>{t.notFound.title}</h1>
      <p className="rise mt-2 text-muted" style={{ "--i": 4 } as React.CSSProperties}>{t.notFound.body}</p>
      <div className="rise mt-8 flex flex-wrap justify-center gap-3" style={{ "--i": 5 } as React.CSSProperties}>
        <Link href="/dashboard" className={btn}>
          {t.common.goHome}
        </Link>
        <Link href="/" className={btnGhost}>
          {t.common.startPage}
        </Link>
      </div>
    </div>
  );
}
