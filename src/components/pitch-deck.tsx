"use client";

import { ArrowLeft, ArrowRight, Expand, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PitchSlide } from "@/lib/pitch";
import { Ambient } from "@/components/marketing-fx";
import { Tilt } from "@/components/marketing-tilt";
import { Odometer } from "@/components/odometer";

/**
 * Full-screen slides over the site. Arrows / space / swipe move, F goes full screen, Esc or × goes straight back to
 * the page the presentation was opened from.
 */
export function PitchDeck({ slides }: { slides: PitchSlide[] }) {
  const router = useRouter();
  // `prev` is the slide that is leaving (it fades out over the new one, 130ms); `dir` is the way we are travelling
  const [view, setView] = useState<{ index: number; prev: number | null; dir: 0 | 1 | -1 }>({ index: 0, prev: null, dir: 0 });
  const { index, prev, dir } = view;
  const touch = useRef<number | null>(null);
  const last = slides.length - 1;
  const go = useCallback(
    (next: number) =>
      setView((v) => {
        const n = Math.max(0, Math.min(last, next));
        return n === v.index ? v : { index: n, prev: v.index, dir: n > v.index ? 1 : -1 };
      }),
    [last],
  );

  // the leaving copy is only decoration: drop it once its exit has played
  useEffect(() => {
    if (prev === null) return;
    const id = window.setTimeout(() => setView((v) => (v.prev === prev ? { ...v, prev: null } : v)), 180);
    return () => window.clearTimeout(id);
  }, [prev, index]);

  const close = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    if (window.history.length > 1) router.back();
    else router.push("/dashboard");
  }, [router]);

  const fullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") { e.preventDefault(); go(index + 1); }
      else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); go(index - 1); }
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(last);
      else if (e.key === "Escape" && !document.fullscreenElement) close();
      else if (e.key.toLowerCase() === "f") fullscreen();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, last, go, close, fullscreen]);

  const slide = slides[index];
  const control = "pd-ctl flex size-12 items-center justify-center rounded-full border border-border bg-surface text-heading shadow-card transition hover:border-brand active:scale-95 motion-reduce:active:scale-100 disabled:opacity-30";

  return (
    <div
      data-pitch
      className="fixed inset-0 z-50 isolate flex flex-col overflow-hidden bg-background"
      onTouchStart={(e) => { touch.current = e.touches[0]?.clientX ?? null; }}
      onTouchEnd={(e) => {
        const start = touch.current;
        const end = e.changedTouches[0]?.clientX;
        touch.current = null;
        if (start === null || end === undefined || Math.abs(end - start) < 50) return;
        go(index + (end < start ? 1 : -1));
      }}
    >
      <Ambient variant="deck" />
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-border/50">
        <div className="pd-progress h-full bg-brand" style={{ transform: `scaleX(${(index + 1) / slides.length})` }} />
      </div>
      <div className="flex items-center justify-between gap-3 px-4 pt-[max(env(safe-area-inset-top),1rem)] sm:px-8">
        <p className="text-sm font-bold text-muted tabular-nums">{index + 1} / {slides.length}</p>
        <div className="flex items-center gap-2">
          <button type="button" onClick={fullscreen} className="hidden size-11 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-heading sm:flex" aria-label="Цял екран (F)" title="Цял екран (F)">
            <Expand size={20} aria-hidden="true" />
          </button>
          <button type="button" onClick={close} className="flex size-11 items-center justify-center rounded-full bg-surface-2 text-heading hover:bg-border" aria-label="Затвори презентацията (Esc)" title="Затвори (Esc)">
            <X size={22} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-5 py-6 sm:px-12">
        <div key={index} className={`w-full max-w-5xl ${dir === 0 ? "fade-in" : dir > 0 ? "pd-in-next" : "pd-in-prev"}`}>
          <Slide slide={slide} />
        </div>
        {prev !== null && (
          <div aria-hidden="true" inert key={`out-${prev}-${index}`} className="pointer-events-none absolute inset-0 flex items-center justify-center px-5 py-6 sm:px-12">
            <div className={`pd-still w-full max-w-5xl ${dir > 0 ? "pd-out-next" : "pd-out-prev"}`}>
              <Slide slide={slides[prev]} still />
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-4 px-4 pb-[max(env(safe-area-inset-bottom),1.25rem)] sm:px-8">
        <button type="button" onClick={() => go(index - 1)} disabled={index === 0} className={control} aria-label="Назад" data-dir="prev">
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <div className="flex flex-wrap justify-center gap-1.5" role="tablist" aria-label="Слайдове">
          {slides.map((_, i) => (
            <button key={i} type="button" role="tab" aria-selected={i === index} aria-label={`Слайд ${i + 1}`} onClick={() => go(i)}
              className={`h-2.5 rounded-full transition-[width,background-color] duration-200 ease-out ${i === index ? "w-8 bg-brand" : "w-2.5 bg-border hover:bg-muted"}`} />
          ))}
        </div>
        <button type="button" onClick={() => go(index + 1)} disabled={index === last} className={control} aria-label="Напред" data-dir="next">
          <ArrowRight size={20} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function Eyebrow({ children }: { children: string }) {
  return <p className="text-sm font-extrabold uppercase tracking-[0.18em] text-brand sm:text-base">{children}</p>;
}

/** "13,8%" -> the 13 rolls, the rest stays; a still copy (the slide that is leaving) shows the plain text. */
function StatValue({ value, still }: { value: string; still: boolean }) {
  const m = /^(\D*)(\d{1,3})(.*)$/.exec(value);
  if (still || !m) return <>{value}</>;
  return (
    <>
      {m[1]}<Odometer value={Number(m[2])} />{m[3]}
    </>
  );
}

function Slide({ slide, still = false }: { slide: PitchSlide; still?: boolean }) {
  switch (slide.kind) {
    case "title":
      return (
        <div className="stagger text-center">
          <Eyebrow>{slide.eyebrow}</Eyebrow>
          <h1 className="mt-4 text-6xl font-extrabold tracking-tight text-heading sm:text-8xl">
            One<span className="text-accent">ForAll</span>
          </h1>
          <p className="mx-auto mt-6 max-w-3xl text-xl leading-relaxed text-foreground sm:text-3xl">{slide.subtitle}</p>
          <p className="mt-10 text-lg font-bold text-accent-text sm:text-xl">{slide.foot}</p>
        </div>
      );
    case "stats":
      return (
        <div className="stagger">
          <Eyebrow>{slide.eyebrow}</Eyebrow>
          <h2 className="mt-3 max-w-4xl text-3xl font-extrabold leading-tight text-heading sm:text-5xl">{slide.title}</h2>
          <div className="stagger mt-8 grid gap-4 sm:grid-cols-3">
            {slide.stats.map((s) => (
              <Tilt key={s.value + s.label} className="rounded-3xl border border-border bg-surface p-6 shadow-card" max={5}>
                <p className="text-4xl font-extrabold text-brand tabular-nums sm:text-5xl"><StatValue value={s.value} still={still} /></p>
                <p className="mt-2 text-base leading-snug text-foreground sm:text-lg">{s.label}</p>
              </Tilt>
            ))}
          </div>
          <p className="mt-6 text-lg text-foreground sm:text-xl">{slide.note}</p>
          <p className="mt-2 text-sm text-muted">Източник: {slide.source}</p>
        </div>
      );
    case "flow":
      return (
        <div className="stagger">
          <Eyebrow>{slide.eyebrow}</Eyebrow>
          <h2 className="mt-3 text-3xl font-extrabold leading-tight text-heading sm:text-5xl">{slide.title}</h2>
          <ol className="stagger mt-8 grid gap-3 sm:grid-cols-3">
            {slide.steps.map((step, i) => (
              <li key={step} className="flex items-center gap-4 rounded-3xl border border-border bg-surface p-5 shadow-card">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand text-lg font-extrabold text-brand-fg">{i + 1}</span>
                <span className="text-lg font-bold leading-snug text-heading sm:text-xl">{step}</span>
              </li>
            ))}
          </ol>
          <p className="mt-6 text-lg text-foreground sm:text-xl">{slide.note}</p>
        </div>
      );
    case "points":
      return (
        <div className="stagger">
          <Eyebrow>{slide.eyebrow}</Eyebrow>
          <h2 className="mt-3 max-w-4xl text-3xl font-extrabold leading-tight text-heading sm:text-5xl">{slide.title}</h2>
          <div className={`stagger mt-8 grid gap-4 ${slide.points.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
            {slide.points.map((p) => (
              <Tilt key={p.title} className="rounded-3xl border border-border bg-surface p-6 shadow-card" max={5}>
                <p className="text-xl font-extrabold text-heading sm:text-2xl">{p.title}</p>
                <p className="mt-2 text-base leading-relaxed text-foreground sm:text-lg">{p.body}</p>
              </Tilt>
            ))}
          </div>
        </div>
      );
    case "close":
      return (
        <div className="stagger text-center">
          <h2 className="text-5xl font-extrabold text-heading sm:text-7xl">{slide.title}</h2>
          <p className="mt-4 text-2xl text-accent-text sm:text-3xl">{slide.subtitle}</p>
          <div className="stagger mt-10 flex flex-wrap justify-center gap-3">
            {slide.links.map((l) => (
              <Link key={l.href} href={l.href} className="mk-cta inline-flex min-h-12 items-center rounded-full bg-brand px-6 text-lg font-bold text-brand-fg transition active:scale-[.97] motion-reduce:active:scale-100 hover:brightness-110">
                {l.label}
              </Link>
            ))}
          </div>
        </div>
      );
  }
}
