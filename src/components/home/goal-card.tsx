import { Card } from "@/components/ui";
import type { Dict } from "@/lib/i18n/dictionaries";
import "@/styles/home.css";

/** Your dream job as a track, with a marker where you are and the one gap that matters most. */
export function GoalCard({ dream, percent, gap, t }: { dream: string; percent: number; gap: string | null; t: Dict }) {
  const d = t.dashboard;
  return (
    <Card className="flex h-full flex-col justify-between gap-5">
      <div>
        <p className="text-xs font-bold tracking-wider text-muted uppercase">{d.goalTitle}</p>
        <h2 className="mt-1 font-heading text-xl font-bold break-words text-heading sm:text-2xl">{dream}</h2>
      </div>
      <div>
        <div className="home-track" style={{ "--p": percent / 100 } as React.CSSProperties} role="img" aria-label={`${d.goalHere}: ${d.goalProgress(percent)}`}>
          <div className="home-track-fill" />
          <div className="home-marker" />
        </div>
        <p className="mt-3 text-sm font-semibold text-heading">{d.goalProgress(percent)}</p>
        {gap && <p className="mt-0.5 text-sm text-muted">{d.goalGap(gap)}</p>}
      </div>
    </Card>
  );
}
