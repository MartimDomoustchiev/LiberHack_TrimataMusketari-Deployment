import Link from "next/link";
import type { CSSProperties } from "react";
import { Check, LockKeyhole, MessagesSquare, Play, Star } from "lucide-react";
import { Tag } from "@/components/ui";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { GameMap, MapStop } from "@/lib/learn/game-map";
import { ScrollToMapStop } from "./scroll-to-map-stop";

const positions = [38, 54, 63, 48, 34, 45];
const spacing = "relative grid min-h-28 w-full grid-cols-[var(--stop-x)_0_minmax(0,1fr)] items-center rounded-2xl";
const coin = {
  done: "border-line-accent bg-brand-soft text-flame-ink",
  current: "border-flame-ink bg-brand text-brand-fg ring-4 ring-sand",
  available: "border-line-warm bg-surface text-brand",
  passed: "border-sun bg-sun-soft text-sun-ink",
  ready: "border-line-cool bg-lagoon-soft text-lagoon-ink",
  locked: "border-border bg-surface-2 text-muted",
};

function TrailStop({ stop, x, nextX, t }: { stop: MapStop; x: number; nextX?: number; t: Dict }) {
  const copy = t.learnGame;
  const interview = stop.kind === "interview";
  const locked = stop.state === "locked";
  const current = stop.state === "current";
  const complete = stop.state === "done" || stop.state === "passed";
  const Icon = locked ? LockKeyhole : complete ? Check : interview ? MessagesSquare : Play;
  const title = interview ? copy.interview : stop.title;
  const caption = current ? (stop.read ? t.learn.path.continue : copy.start)
    : stop.state === "passed" ? copy.interviewPassed : undefined;
  const stars = stop.kind === "lesson" && complete ? stop.stars : 0;
  const label = [
    stop.kind === "lesson" ? copy.lesson(stop.number, stop.title) : title,
    locked ? copy.locked : complete ? (interview ? copy.interviewPassed : copy.completed) : caption ?? copy.available,
    stars ? copy.stars(stars) : null,
  ].filter(Boolean).join(", ");

  const content = (
    <>
      <span aria-hidden="true" className={`relative col-start-2 row-start-1 grid justify-self-center place-items-center rounded-full border border-b-4 ${current || interview ? "size-18" : "size-15"} ${coin[stop.state]} ${!locked ? "shadow-card" : ""}`}>
        <Icon size={current || interview ? 27 : 23} strokeWidth={2.5} className={Icon === Play ? "fill-current" : undefined} />
        {stars > 0 && (
          <span className="absolute -bottom-3 flex gap-0.5 rounded-full border border-sun bg-sun-soft px-1.5 py-0.5 text-sun-ink">
            {Array.from({ length: stars }, (_, index) => <Star key={index} size={12} className="fill-current" />)}
          </span>
        )}
      </span>
      <span
        aria-hidden="true"
        className={`row-start-1 flex min-w-0 flex-col gap-1.5 ${x <= 50 ? "col-start-3 ml-12 items-start" : "col-start-1 mr-12 items-end text-right"}`}
      >
        {caption && <span className={`rounded-full px-2.5 py-1 text-xs leading-tight font-bold ${current ? "bg-brand text-brand-fg" : "bg-sun-soft text-sun-ink"}`}>{caption}</span>}
        <span className={`line-clamp-3 text-sm leading-snug font-semibold wrap-anywhere ${locked ? "text-muted" : "text-heading"}`}>{title}</span>
      </span>
    </>
  );
  const style = { "--stop-x": `${x}%` } as CSSProperties;

  return (
    <li id={`map-${stop.kind}-${stop.id}`} className="relative scroll-mt-40 md:scroll-mt-44">
      {nextX !== undefined && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-1/2 h-full ${complete ? "bg-line-accent" : "bg-border"}`}
          style={{ clipPath: `polygon(calc(${x}% - 2px) 0, calc(${x}% + 2px) 0, calc(${nextX}% + 2px) 100%, calc(${nextX}% - 2px) 100%)` }}
        />
      )}
      {locked ? (
        <div className={spacing} style={style}>
          <span className="sr-only">{label}</span>
          {content}
        </div>
      ) : (
        <Link
          href={`/${interview ? "interview" : "learn"}/${stop.id}`}
          prefetch={false}
          aria-current={current ? "step" : undefined}
          aria-label={label}
          className={`${spacing} scroll-mt-40 hover:bg-brand-soft/30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand md:scroll-mt-44`}
          style={style}
        >
          {content}
        </Link>
      )}
    </li>
  );
}

function Trail({ stops, t }: { stops: MapStop[]; t: Dict }) {
  return (
    <ol role="list" className="isolate">
      {stops.map((stop, index) => (
        <TrailStop
          key={`${stop.kind}-${stop.id}`}
          stop={stop}
          x={positions[index % positions.length]}
          nextX={index + 1 < stops.length ? positions[(index + 1) % positions.length] : undefined}
          t={t}
        />
      ))}
    </ol>
  );
}

export function LearningMap({ map, t }: { map: GameMap; t: Dict }) {
  return (
    <div className="space-y-6">
      {map.chapters.map(({ id, title, level, steps, interview }) => (
        <section key={id} aria-labelledby={`chapter-${id}`} className="rounded-3xl border border-border bg-surface shadow-card">
          <header className="rounded-t-3xl border-b border-line-cool bg-lavender p-4 sm:px-6">
            <Tag tone="lagoon">{t.learn.path.levels[level]}</Tag>
            <h2 id={`chapter-${id}`} className="mt-1.5 text-xl leading-tight font-bold wrap-anywhere text-heading sm:text-2xl">{title}</h2>
          </header>
          <div className="px-3 pb-2 sm:px-6">
            {steps.length === 0 && <Trail stops={[interview]} t={t} />}
            {steps.map((step, index) => (
              <section key={step.id} aria-labelledby={`step-${step.id}`} className="border-b border-border/60 pt-4 last:border-b-0">
                <h3 id={`step-${step.id}`} className="px-2 text-sm font-semibold wrap-anywhere text-muted">{step.title}</h3>
                <Trail stops={index === steps.length - 1 ? [...step.lessons, interview] : step.lessons} t={t} />
              </section>
            ))}
          </div>
        </section>
      ))}
      {map.targetId && <ScrollToMapStop id={map.targetId} />}
    </div>
  );
}
