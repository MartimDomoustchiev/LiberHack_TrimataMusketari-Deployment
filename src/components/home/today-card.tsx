import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { Odometer } from "@/components/odometer";
import type { TodayState } from "@/lib/home/today";
import type { Dict } from "@/lib/i18n/dictionaries";
import "@/styles/home.css";

const cta =
  "home-nudge press inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#dfbfa0] px-6 py-3 text-base font-bold text-[#2a1a12] transition hover:brightness-105";
const quiet = "inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-bold text-[#f6ece1] underline-offset-4 hover:underline";

/** The one thing to do now. A lesson in progress, a goal to choose, or "you are up to date". */
export function TodayCard({ state, jobNote, t }: { state: TodayState; jobNote: { title: string; skill: string } | null; t: Dict }) {
  const d = t.dashboard;
  return (
    <section aria-labelledby="today-title" className="relative overflow-hidden rounded-3xl bg-ink-band p-6 text-white shadow-lift sm:p-8">
      <span className="home-blob home-blob-a" aria-hidden="true" />
      <span className="home-blob home-blob-b" aria-hidden="true" />
      <div className="relative">
        <p className="text-xs font-bold uppercase tracking-wider text-[#f6ece1]">{d.todayEyebrow}</p>

        {state.kind === "lesson" && (
          <>
            <h2 id="today-title" className="mt-1 font-heading text-2xl font-bold text-white sm:text-4xl">{state.lesson.title}</h2>
            <p className="mt-1 text-[#f6ece1]">{d.todayInChapter(state.lesson.chapterTitle, state.lesson.stepTitle)}</p>
            {state.total > 0 && (
              <div className="mt-5 max-w-md">
                <div className="flex items-baseline justify-between text-sm font-semibold text-[#f6ece1]">
                  <span>{d.todayProgress(state.done, state.total)}</span>
                  <Odometer value={Math.round((state.done / state.total) * 100)} className="text-base font-bold text-white" />
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/15">
                  <div className="grow-x h-full rounded-full bg-[#dfbfa0]" style={{ width: `${Math.round((state.done / state.total) * 100)}%` }} />
                </div>
              </div>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link href={`/learn/${state.lesson.id}`} className={cta}>
                {d.todayContinue} <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
          </>
        )}

        {state.kind === "start" && (
          <>
            <h2 id="today-title" className="mt-1 font-heading text-2xl font-bold text-white sm:text-4xl">{d.todayStartTitle}</h2>
            <p className="mt-2 max-w-lg text-[#f6ece1]">{d.todayStartBody}</p>
            <div className="mt-6">
              <Link href="/career/career" className={cta}>
                {d.todayStartCta} <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
          </>
        )}

        {state.kind === "caught-up" && (
          <>
            <h2 id="today-title" className="mt-1 font-heading text-2xl font-bold text-white sm:text-4xl">{d.todayDoneTitle}</h2>
            <p className="mt-2 max-w-lg text-[#f6ece1]">{d.todayDoneBody}</p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link href="/log" className={cta}>
                {d.todayLog} <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link href="/internships" className={quiet}>{d.todayJobs}</Link>
            </div>
          </>
        )}

        {jobNote && (
          <p className="mt-6 inline-flex max-w-full items-start gap-2 rounded-xl bg-white/10 px-3.5 py-2.5 text-sm text-[#f6ece1]">
            <Sparkles size={16} className="mt-0.5 shrink-0 text-[#dfbfa0]" aria-hidden="true" />
            <span className="min-w-0 wrap-anywhere">{d.todayJobNote(jobNote.title, jobNote.skill)}</span>
          </p>
        )}
      </div>
    </section>
  );
}
