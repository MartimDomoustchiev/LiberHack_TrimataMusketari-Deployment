"use client";

import { Castle, Check, Flame, Lock, MapPin, Play, Star, Trophy, Zap } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Odometer } from "@/components/odometer";
import { DICTS, type Lang } from "@/lib/i18n/dictionaries";
import { regionFor, trailX, type PlayerStats, type Theme } from "@/lib/learn/game";
import { PathSwitcher, type PathChoice } from "./path-switcher";
import { Fox } from "./fox";
import { Scenery } from "./scenery";
import { play } from "./sound";
import { Tilt } from "./tilt";

export type WorldLesson = { id: string; title: string; status: "done" | "available" | "locked"; stars: 0 | 1 | 2 | 3 };
export type WorldChapter = {
  id: string;
  title: string;
  levelTag: string;
  skipped: boolean;
  progress: { done: number; total: number };
  steps: { id: string; title: string; lessons: WorldLesson[] }[];
  boss: "locked" | "ready" | "done";
};

const NODE_GAP = 116; // px between two levels
const SIGN = 64; // px for a step's signpost
const BOSS = 170; // px for the stage's boss
const TOP = 150; // px for the region's banner

type Item =
  | { kind: "sign"; y: number; title: string }
  | { kind: "node"; y: number; x: number; lesson: WorldLesson; number: number }
  | { kind: "boss"; y: number; x: number };

/** Where everything of one region goes: y in px from the region's top, x as a fraction of the trail's width. */
function layout(chapter: WorldChapter, firstNumber: number, currentId: string | null) {
  const items: Item[] = [];
  let y = TOP;
  let k = 0;
  for (const step of chapter.steps) {
    items.push({ kind: "sign", y, title: step.title });
    y += SIGN;
    for (const lesson of step.lessons) {
      if (lesson.id === currentId) y += 56; // room for the "Start" bubble above the current level
      items.push({ kind: "node", y: y + 44, x: trailX(k), lesson, number: firstNumber + k });
      y += NODE_GAP;
      k++;
    }
  }
  items.push({ kind: "boss", y: y + 60, x: 0.5 });
  return { items, height: y + BOSS + 120, count: k };
}

/** A smooth road through the points (x in 0..100, y in px), drawn with vertical tangents between stops. */
function road(points: { x: number; y: number }[]) {
  if (points.length === 0) return "";
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const mid = (b.y - a.y) / 2;
    d += ` C ${a.x} ${a.y + mid}, ${b.x} ${b.y - mid}, ${b.x} ${b.y}`;
  }
  return d;
}

export function World({ lang, chapters, stats, theme, dream, currentId, fromId, paths = [] }: {
  lang: Lang;
  chapters: WorldChapter[];
  stats: PlayerStats;
  theme: Theme;
  dream: string;
  currentId: string | null;
  fromId: string | null;
  /** All the person's paths, for the switcher in the bar (shown from two paths on). */
  paths?: PathChoice[];
}) {
  const copy = DICTS[lang].learn.game;
  const current = useRef<HTMLAnchorElement>(null);
  const justFinished = fromId !== null && chapters.some((c) => c.steps.some((s) => s.lessons.some((l) => l.id === fromId && l.status === "done")));
  const [toast, setToast] = useState(justFinished && currentId !== null && currentId !== fromId);

  useEffect(() => {
    const el = current.current;
    if (!el) return;
    const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = window.setTimeout(() => {
      el.scrollIntoView({ block: "center", behavior: instant ? "auto" : "smooth" });
      if (justFinished) play("unlock");
    }, justFinished ? 350 : 0);
    const hide = window.setTimeout(() => setToast(false), 3800);
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(hide);
    };
  }, [justFinished]);

  const lessonsIn = (c: WorldChapter) => c.steps.reduce((n, s) => n + s.lessons.length, 0);
  const firstNumber = chapters.map((_, i) => 1 + chapters.slice(0, i).reduce((n, c) => n + lessonsIn(c), 0));
  return (
    <div className="-mx-4 sm:mx-0">
      {/* the player's bar */}
      <div className="sticky top-0 z-10 pb-3 pl-28 pr-4 pt-3 sm:px-0">
        <div className="mx-auto flex max-w-2xl items-center gap-2 rounded-2xl border-2 border-border bg-surface/95 px-3 py-2 shadow-[0_4px_0_0_var(--border)] backdrop-blur">
          <span className="flex items-center gap-1.5 rounded-xl px-2 py-1 font-extrabold text-flame-ink" title={copy.streak(stats.streak)}>
            <Flame size={20} className={stats.playedToday ? "g-flame fill-flame text-flame" : "text-muted"} aria-hidden="true" />
            <Odometer value={stats.streak} />
            <span className="sr-only">{copy.streak(stats.streak)}</span>
          </span>
          <span className="flex items-center gap-1.5 rounded-xl px-2 py-1 font-extrabold text-sun-ink">
            <Zap size={20} className="fill-sun text-sun" aria-hidden="true" />
            <Odometer value={stats.xp} />
            <span className="sr-only">{copy.xp}</span>
          </span>
          <span className="hidden whitespace-nowrap text-sm font-bold text-muted sm:inline">{copy.today(stats.todayXp)}</span>
          {paths.length > 1 && <PathSwitcher label={copy.switchPath} paths={paths} />}
        </div>
      </div>

      {/* hello */}
      <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 pb-4 sm:px-0">
        <Fox theme={theme} size={64} className="g-anim-bob" />
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold text-heading sm:text-3xl">{copy.mapTitle}</h1>
          <p className="truncate text-muted">{dream}</p>
        </div>
      </div>

      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-20 lg:bottom-6 flex justify-center">
        {toast && <p className="g-anim-pop rounded-full bg-heading px-4 py-2 font-extrabold text-background shadow-lift">{copy.unlocked}</p>}
      </div>

      <ol className="space-y-6">
        {chapters.map((chapter, ci) => {
          const region = regionFor(ci);
          const { items, height } = layout(chapter, firstNumber[ci], currentId);
          const nodes = items.filter((i): i is Extract<Item, { kind: "node" | "boss" }> => i.kind !== "sign");
          const points = nodes.map((n) => ({ x: n.x * 100, y: n.y }));
          const reached = nodes.findIndex((n) => n.kind === "node" ? n.lesson.status !== "done" : chapter.boss !== "done");
          const walked = points.slice(0, reached === -1 ? points.length : reached + 1);
          // the level that was just finished is in this stage: only the newest stretch of the trail draws itself
          const finishedHere = justFinished && chapter.steps.some((st) => st.lessons.some((l) => l.id === fromId));
          const drawLast = finishedHere && walked.length > 1;
          const trailProps = { "aria-hidden": true, className: "absolute inset-0 h-full w-full", viewBox: `0 0 100 ${height}`, preserveAspectRatio: "none" } as const;
          const walkedPath = (pts: { x: number; y: number }[]) => (
            <path d={road(pts)} fill="none" stroke="var(--accent)" strokeWidth="6" strokeDasharray="1 11" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          );
          return (
            <li key={chapter.id} aria-labelledby={`stage-${chapter.id}`} className={`g-region g-region-${region.index} relative overflow-hidden sm:rounded-[2rem]`} style={{ height }}>
              <Scenery kind={region.scenery} height={height} />

              {/* the stage banner */}
              <Tilt className="rise absolute inset-x-4 top-5 z-[1] mx-auto max-w-md rounded-2xl border-2 border-border bg-surface/90 px-4 py-3 shadow-[0_5px_0_0_var(--border)] backdrop-blur">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-extrabold uppercase tracking-wide text-accent-text">{copy.stage(ci + 1)} · {chapter.levelTag}</p>
                  <p className="text-xs font-bold text-muted tabular-nums">{copy.stageProgress(chapter.progress.done, chapter.progress.total)}</p>
                </div>
                <h2 id={`stage-${chapter.id}`} className="mt-0.5 text-lg leading-snug font-extrabold text-heading">{chapter.title}</h2>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2">
                  <div className="grow-x h-full rounded-full bg-accent" style={{ width: `${(100 * chapter.progress.done) / Math.max(1, chapter.progress.total)}%`, animationDelay: "300ms" }} />
                </div>
                {chapter.skipped && <p className="mt-1 text-xs font-bold text-success">{copy.skippedStage}</p>}
              </Tilt>

              {/* the trail */}
              <div className="absolute inset-y-0 left-1/2 w-full max-w-[26rem] -translate-x-1/2">
                <svg aria-hidden="true" className="absolute inset-0 h-full w-full" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none">
                  <path d={road(points)} fill="none" stroke="var(--road)" strokeWidth="22" strokeLinecap="round" vectorEffect="non-scaling-stroke" opacity="0.9" />
                  <path d={road(points)} fill="none" stroke="var(--deco)" strokeWidth="4" strokeDasharray="2 12" strokeLinecap="round" vectorEffect="non-scaling-stroke" opacity="0.45" />
                </svg>
                {/* the walked part of the trail draws itself: a wipe from the top, or only the newest stretch after a level was finished */}
                {walked.length > 2 && drawLast && <svg {...trailProps}>{walkedPath(walked.slice(0, -1))}</svg>}
                {walked.length > 1 && (
                  <svg {...trailProps} className={`${trailProps.className} ${drawLast ? "g-trail-last" : "g-trail-draw"}`}
                    style={drawLast ? ({ "--y0": `${(100 * walked[walked.length - 2].y) / height}%` } as CSSProperties) : undefined}>
                    {walkedPath(walked)}
                  </svg>
                )}

                <ol className="relative h-full">
                  {items.map((item, i) => {
                    if (item.kind === "sign") {
                      return (
                        <li key={`s${i}`} className="absolute left-1/2 w-[86%] -translate-x-1/2" style={{ top: item.y }}>
                          <p className="mx-auto flex w-fit max-w-full items-center gap-1.5 rounded-full bg-surface/90 px-3 py-1.5 text-sm font-bold text-heading shadow-[0_3px_0_0_var(--border)] backdrop-blur">
                            <MapPin size={15} className="shrink-0 text-accent" aria-hidden="true" />
                            <span className="truncate">{item.title}</span>
                          </p>
                        </li>
                      );
                    }
                    if (item.kind === "boss") {
                      const label = chapter.boss === "done" ? copy.bossDone : chapter.boss === "ready" ? copy.bossReady : copy.bossLocked;
                      const state = chapter.boss === "done" ? "done" : chapter.boss === "ready" ? "current" : "locked";
                      const inner = chapter.boss === "done" ? <Trophy size={40} strokeWidth={2.2} /> : chapter.boss === "ready" ? <Castle size={42} strokeWidth={2.2} /> : <Lock size={32} strokeWidth={2.4} />;
                      return (
                        <li key="boss" className="g-node-in absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2" data-hop={chapter.boss === "ready" || undefined}
                          style={{ left: `${item.x * 100}%`, top: item.y, "--n": Math.min(nodes.length, 9) } as CSSProperties}>
                          {chapter.boss === "locked"
                            ? <span className="g-node" data-boss data-state={state} role="img" aria-label={label}>{inner}</span>
                            : <Link href={`/interview/${chapter.id}`} className="g-node" data-pulse={chapter.boss === "ready" || undefined} data-boss data-state={state} aria-label={label}>{inner}</Link>}
                          <span aria-hidden="true" className="rounded-full bg-surface/90 px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wide text-heading">{copy.boss.split(":")[0]}</span>
                        </li>
                      );
                    }
                    const { lesson, x, y } = item;
                    const isCurrent = lesson.id === currentId;
                    const state = lesson.status === "done" ? "done" : isCurrent || lesson.status === "available" ? "current" : "locked";
                    const label = state === "done" ? copy.nodeDone(item.number, lesson.title, lesson.stars) : state === "current" ? copy.nodeCurrent(item.number, lesson.title) : copy.nodeLocked(item.number, lesson.title);
                    const arrived = isCurrent && justFinished && lesson.id !== fromId; // it was locked a moment ago
                    const foxLeft = x > 0.5 ? x - 0.32 : x + 0.32;
                    const fox = isCurrent && (
                      <li key="fox" aria-hidden="true" className="g-node-in absolute -translate-x-1/2 -translate-y-[62%]"
        style={{ left: `${foxLeft * 100}%`, top: y, "--n": 5, ...(arrived ? { animation: "g-arrive 720ms var(--ease-spring) 1100ms backwards" } : null) } as CSSProperties}>
                        <Fox theme={theme} standing size={68} className="g-anim-bob [animation-delay:-1.2s]" />
                      </li>
                    );
                    return [fox,
                      <li key={lesson.id} className="absolute" style={{ left: `${x * 100}%`, top: y }}>
                        {isCurrent && (
                          <div aria-hidden="true" className="g-anim-bob absolute -top-[5.4rem] left-0 -translate-x-1/2"><p className="g-bubble">{lesson.status === "available" && chapter.progress.done === 0 && ci === 0 ? copy.startHere : copy.continueHere}</p></div>
                        )}
                        <div className={`${arrived ? "g-node-arrive" : "g-node-in"} relative -translate-x-1/2 -translate-y-1/2`} data-hop={(isCurrent && !arrived) || undefined}
                          style={{ "--n": Math.min(nodes.findIndex((n) => n.kind === "node" && n.lesson.id === lesson.id), 9) } as CSSProperties}>
                          {state === "locked" ? (
                            <span className="g-node" data-state="locked" role="img" aria-label={label}><Lock size={26} strokeWidth={2.6} /></span>
                          ) : (
                            <Link
                              ref={isCurrent ? current : undefined}
                              href={`/learn/${lesson.id}`}
                              prefetch={false}
                              aria-label={label}
                              data-current={isCurrent || undefined}
                              className={`g-node ${lesson.id === fromId ? "g-anim-unlock" : ""}`}
                              data-pulse={isCurrent || undefined}
                              data-state={state}
                            >
                              {state === "done" ? (lesson.stars === 3 ? <Star size={30} strokeWidth={2.4} className="fill-current" /> : <Check size={32} strokeWidth={3} />) : <Play size={34} strokeWidth={2.4} className="ml-1 fill-current" />}
                            </Link>
                          )}
                          {state === "done" && (
                            <span aria-hidden="true" className="absolute left-1/2 top-full mt-2.5 flex -translate-x-1/2 gap-0.5">
                              {[1, 2, 3].map((n) => <Star key={n} size={14} strokeWidth={2} className={n <= lesson.stars ? "fill-sun text-sun-ink" : "fill-surface text-border"} />)}
                            </span>
                          )}
                        </div>
                      </li>,
                    ];
                  })}
                </ol>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** No v3 path yet (or only an old one): the fox invites the learner to build their world (`children`: the form). */
export function EmptyWorld({ lang, theme, children }: { lang: Lang; theme: Theme; children?: ReactNode }) {
  const copy = DICTS[lang].learn.game;
  return (
    <section className="g-region g-region-0 relative mx-auto flex min-h-[70vh] max-w-2xl flex-col items-center justify-center overflow-hidden rounded-[2rem] px-6 py-12 text-center">
      <Scenery kind="city" height={600} />
      <div className="stagger relative flex flex-col items-center gap-4">
        <Fox theme={theme} standing size={150} className="g-anim-bob" />
        <h1 className="text-3xl font-extrabold text-heading sm:text-4xl">{copy.emptyTitle}</h1>
        <p className="max-w-md text-lg text-foreground">{copy.emptyBody}</p>
        {children ?? <Link href="/career" className="g-btn mt-2">{copy.emptyCta}</Link>}
      </div>
    </section>
  );
}
