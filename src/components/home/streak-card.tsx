import { Flame } from "lucide-react";
import { Odometer } from "@/components/odometer";
import { Card } from "@/components/ui";
import type { Dict } from "@/lib/i18n/dictionaries";
import "@/styles/home.css";

/** The streak: a flame that lights once, the count rolling up, and the last seven days as dots (today on the right). */
export function StreakCard({ count, playedToday, week, days, lang, t }: {
  count: number; playedToday: boolean; week: boolean[]; days: string[]; lang: string; t: Dict;
}) {
  const d = t.dashboard;
  const weekday = new Intl.DateTimeFormat(lang, { weekday: "narrow", timeZone: "UTC" });
  return (
    <Card className="flex h-full flex-col justify-between gap-5">
      <div className="flex items-center gap-3">
        <Flame size={40} aria-hidden="true" className={`home-flame ${count > 0 ? "fill-flame text-flame" : "text-muted"}`} />
        <div>
          <p className="font-heading text-3xl leading-none font-bold text-heading">
            <Odometer value={count} />
          </p>
          <p className="mt-1 text-sm font-semibold text-muted">{d.streakDays(count)}</p>
        </div>
      </div>
      <div>
        <ol className="flex items-end justify-between gap-1" aria-label={d.streakDays(count)}>
          {days.map((day, i) => {
            const isToday = i === days.length - 1;
            return (
              <li key={day} className="flex flex-col items-center gap-1.5">
                <span
                  className={`home-dot block size-6 rounded-full ${week[i] ? "bg-flame" : "bg-sand-soft"} ${isToday ? "ring-2 ring-heading/40 ring-offset-2 ring-offset-surface" : ""}`}
                  style={{ "--i": i } as React.CSSProperties}
                />
                <span className="text-[0.7rem] font-semibold text-muted" aria-hidden="true">{weekday.format(new Date(`${day}T12:00:00Z`))}</span>
              </li>
            );
          })}
        </ol>
        <p className="mt-3 text-xs font-semibold text-muted">{playedToday ? d.streakToday : d.streakNotYet}</p>
      </div>
    </Card>
  );
}
