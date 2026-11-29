"use client";

import { ArrowLeft, ArrowRight, ArrowUpRight, Expand, Filter, Map, MessageSquare, Sparkles, Star, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { PITCH_SCREENSHOTS, type PhoneScreenshot, type PitchScreenshot, type PitchSlide, type WebScreenshot } from "@/lib/pitch";
import "@/styles/pitch.css";

/** Full-screen presentation with keyboard, touch and on-screen navigation. */
export function PitchDeck({ slides }: { slides: PitchSlide[] }) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const last = slides.length - 1;
  const go = useCallback((next: number) => setIndex(Math.max(0, Math.min(last, next))), [last]);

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
    stage.current?.scrollTo(0, 0);
  }, [index]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      switch (event.key) {
        case "ArrowRight":
        case " ":
        case "PageDown":
          event.preventDefault();
          go(index + 1);
          break;
        case "ArrowLeft":
        case "PageUp":
          event.preventDefault();
          go(index - 1);
          break;
        case "Home":
          event.preventDefault();
          go(0);
          break;
        case "End":
          event.preventDefault();
          go(last);
          break;
        case "Escape":
          close();
          break;
        case "f":
        case "F":
          fullscreen();
          break;
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, last, go, close, fullscreen]);

  const slide = slides[index];
  const control = "flex size-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-heading disabled:opacity-35";

  return (
    <div
      data-pitch
      lang="bg"
      className={`fixed inset-0 z-50 isolate flex flex-col overflow-hidden bg-background pd-deck`}
      onTouchStart={(event) => {
        const finger = event.touches[0];
        touch.current = event.touches.length === 1 ? { x: finger.clientX, y: finger.clientY } : null;
      }}
      onTouchCancel={() => { touch.current = null; }}
      onTouchEnd={(event) => {
        const start = touch.current;
        const finger = event.changedTouches[0];
        touch.current = null;
        if (!start || !finger) return;
        const dx = finger.clientX - start.x;
        const dy = finger.clientY - start.y;
        if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy)) go(index + (dx < 0 ? 1 : -1));
      }}
    >
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 bg-border/50">
        <div className="h-full origin-left bg-brand transition-transform duration-300 motion-reduce:transition-none" style={{ transform: `scaleX(${(index + 1) / slides.length})` }} />
      </div>
      <div className={`flex shrink-0 items-center justify-between pd-topBar`}>
        <p className="text-sm font-bold text-muted tabular-nums" aria-live="polite">{index + 1} / {slides.length}</p>
        <div className="flex items-center gap-1">
          <button type="button" onClick={fullscreen} className={control} aria-label="Цял екран (F)" title="Цял екран (F)">
            <Expand size={18} aria-hidden="true" />
          </button>
          <button type="button" onClick={close} className={control} aria-label="Затвори презентацията (Esc)" title="Затвори (Esc)">
            <X size={22} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div ref={stage} className="pd-stage">
        <article key={index} aria-labelledby="pitch-slide-title" className={`pd-slide ${`pd-${slide.kind}`} g-anim-in`}>
          <Slide slide={slide} />
        </article>
      </div>

      <nav className={`flex shrink-0 items-center justify-between pd-bottomBar`} aria-label="Управление на слайдовете">
        <button type="button" onClick={() => go(index - 1)} disabled={index === 0} className={control} aria-label="Назад">
          <ArrowLeft size={21} aria-hidden="true" />
        </button>
        <div className="flex items-center justify-center">
          {slides.map(({ title }, i) => (
            <button
              key={title}
              type="button"
              aria-current={i === index ? "step" : undefined}
              aria-label={`Слайд ${i + 1} · ${title}`}
              onClick={() => go(i)}
              className="pd-dot"
            />
          ))}
        </div>
        <button type="button" onClick={() => go(index + 1)} disabled={index === last} className={control} aria-label="Напред">
          <ArrowRight size={21} aria-hidden="true" />
        </button>
      </nav>
    </div>
  );
}

function SlideHeading({ slide }: { slide: PitchSlide }) {
  return (
    <header className="pd-heading">
      <h1 id="pitch-slide-title" className="pd-titleText">{slide.title}</h1>
      <p className="pd-subtitle">{slide.subtitle}</p>
    </header>
  );
}

const fullWeb = "(min-width: 960px) 57vw, calc(100vw - 40px)";
const smallWeb = "(min-width: 960px) 31vw, calc(100vw - 40px)";
const normalPhone = "(min-width: 960px) 19vw, 46vw";

function Screenshot({ image, sizes, preload }: { image: PitchScreenshot; sizes: string; preload?: boolean }) {
  const { width, height, alt } = PITCH_SCREENSHOTS[image];

  // eager: a slide's screenshots must be there the moment the slide appears on the projector, not after a lazy load
  return <Image src={`/pitch/${image}.jpg`} width={width} height={height} alt={alt} sizes={sizes} preload={preload} loading={preload ? undefined : "eager"} />;
}

function Browser({ image, sizes = fullWeb, preload }: { image: WebScreenshot; sizes?: string; preload?: boolean }) {
  return (
    <div className="pd-browser">
      <div className="pd-browserBar" aria-hidden="true">
        <span className="pd-browserDots"><i /><i /><i /></span>
        <span>tiketko.top{PITCH_SCREENSHOTS[image].url}</span>
      </div>
      <div className="pd-browserScreen">
        <Screenshot image={image} sizes={sizes} preload={preload} />
      </div>
    </div>
  );
}

function Phone({ image, sizes = normalPhone }: { image: PhoneScreenshot; sizes?: string }) {
  return (
    <div className="pd-phone">
      <div className="pd-phoneScreen"><Screenshot image={image} sizes={sizes} /></div>
    </div>
  );
}

const pathIcons = [Map, MessageSquare, Star];
const jobsIcons = [null, Sparkles, Filter];

function Slide({ slide }: { slide: PitchSlide }) {
  const heading = <SlideHeading slide={slide} />;

  switch (slide.kind) {
    case "title": {
      const [web, phone] = slide.shots;
      return (
        <>
          <div className="pd-coverCopy">
            {heading}
            <p className="pd-credit">{slide.foot}</p>
          </div>
          <div className="pd-coverScreens">
            <Browser image={web} preload />
            <Phone image={phone} />
          </div>
        </>
      );
    }
    case "problem":
      return (
        <>
          {heading}
          <dl className="pd-problemStats">
            {slide.stats.map(({ value, label }) => (
              <div key={value}>
                <dt>{value}</dt>
                <dd>{label}</dd>
              </div>
            ))}
          </dl>
          <p className="pd-source">{slide.source}</p>
        </>
      );
    case "solution":
      return (
        <>
          {heading}
          <ol className="pd-steps">
            {slide.shots.map(({ image, caption }) => (
              <li key={image}>
                <p>{caption}</p>
                <Browser image={image} sizes={smallWeb} />
              </li>
            ))}
          </ol>
          <p className="pd-solutionNote"><ArrowRight aria-hidden="true" />{slide.note}</p>
        </>
      );
    case "path": {
      const [map, lesson] = slide.shots;
      return (
        <>
          <div className="pd-pathCopy">
            {heading}
            <ul className="pd-points">
              {slide.points.map((point, i) => {
                const Icon = pathIcons[i];
                return <li key={point}><Icon aria-hidden="true" />{point}</li>;
              })}
            </ul>
          </div>
          <div className="pd-pathScreens">
            <Phone image={map} />
            <Phone image={lesson} />
          </div>
        </>
      );
    }
    case "lesson": {
      const [card, question] = slide.shots;
      return (
        <>
          {heading}
          <div className="pd-lessonSequence">
            <figure>
              <Phone image={card.image} sizes="(min-width: 960px) 24vw, 44vw" />
              <figcaption>{card.caption}</figcaption>
            </figure>
            <div className="pd-lessonArrow"><ArrowRight aria-hidden="true" /></div>
            <figure>
              <Phone image={question.image} sizes="(min-width: 960px) 24vw, 44vw" />
              <figcaption>{question.caption}</figcaption>
            </figure>
          </div>
        </>
      );
    }
    case "feedback":
      return (
        <>
          {heading}
          <div className="pd-feedbackScreen">
            <Phone image={slide.shots[0]} sizes="(min-width: 960px) 27vw, 80vw" />
          </div>
          <ul className="pd-callouts">
            {slide.callouts.map((callout) => <li key={callout}>{callout}</li>)}
          </ul>
        </>
      );
    case "jobs": {
      const [web, phone] = slide.shots;
      return (
        <>
          {heading}
          <div className="pd-jobsScreens">
            <Browser image={web} />
            <Phone image={phone} />
          </div>
          <ul className="pd-jobsBadges">
            {slide.badges.map((badge, i) => {
              const Icon = jobsIcons[i];
              return <li key={badge}>{Icon && <Icon aria-hidden="true" />}{badge}</li>;
            })}
          </ul>
        </>
      );
    }
    case "cv": {
      const [log, document] = slide.shots;
      return (
        <>
          {heading}
          <figure className="pd-cvFlow">
            <Browser image={log} sizes="(min-width: 960px) 44vw, calc(100vw - 40px)" />
            <ArrowRight className="pd-cvArrow" aria-hidden="true" />
            <div className="pd-paper">
              <Screenshot image={document} sizes="(min-width: 960px) 36vw, calc(100vw - 40px)" />
            </div>
            <figcaption>{slide.caption}</figcaption>
          </figure>
        </>
      );
    }
    case "product":
      return (
        <>
          {heading}
          <Browser image={slide.shots[0]} />
          <ul className="pd-tech">
            {slide.badges.map((badge) => <li key={badge}>{badge}</li>)}
          </ul>
        </>
      );
    case "model":
      return (
        <>
          {heading}
          <dl className="pd-modelPrice">
            <dt>{slide.price.value}</dt>
            <dd>{slide.price.label}</dd>
          </dl>
          <dl className="pd-modelCosts">
            {slide.costs.map(({ value, label }) => (
              <div key={label}>
                <dt>{value}</dt>
                <dd>{label}</dd>
              </div>
            ))}
          </dl>
          <p className="pd-modelNote">{slide.note}</p>
          <div className="pd-modelScreen"><Phone image={slide.shots[0]} /></div>
        </>
      );
    case "close":
      return (
        <>
          {heading}
          <div className="pd-fan">
            {slide.shots.map((image) => <Phone key={image} image={image} />)}
          </div>
          <div className="pd-links">
            {slide.links.map(({ label, href }) => (
              <Link key={href} href={href}>
                {label}<ArrowUpRight size={20} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </>
      );
  }
}
