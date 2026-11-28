import type { ReactNode } from "react";
import { BookOpen, Check, GraduationCap, Star, Zap } from "lucide-react";
import type { IconType } from "@/components/ui";
import type { LearnGameDict } from "@/lib/i18n/learn-game";
import type { GameProgress } from "@/lib/learn/game-progress";

const questIcons = { lessonsToday: GraduationCap, perfectToday: Star, earnToday: Zap, logToday: BookOpen };

export function GameMetric({ icon: Icon, label, value, color }: {
  icon: IconType;
  label: string;
  value: ReactNode;
  color: string;
}) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-xs font-semibold text-muted">
        <Icon size={15} className={`shrink-0 ${color}`} aria-hidden="true" />
        <span>{label}</span>
      </dt>
      <dd className="mt-1 font-heading text-base leading-tight font-bold wrap-anywhere text-heading tabular-nums sm:text-lg">{value}</dd>
    </div>
  );
}

export function DailyQuests({ quests, copy }: { quests: GameProgress["quests"]; copy: LearnGameDict }) {
  return (
    <section aria-labelledby="daily-quests" className="space-y-3">
      <h2 id="daily-quests" className="font-heading text-lg font-bold text-heading">{copy.quests}</h2>
      <ul role="list" className="grid gap-2">
        {quests.map(({ key, current, target }) => {
          const done = current >= target;
          const Icon = done ? Check : questIcons[key];
          return (
            <li key={key} className="flex min-w-0 items-center gap-3 rounded-xl bg-surface-2 p-3">
              <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${done ? "bg-success-soft text-success" : "bg-brand-soft text-flame-ink"}`}>
                <Icon size={17} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-semibold text-heading">{copy.quest[key]}</span>
                  <span className="shrink-0 text-muted tabular-nums">{current}/{target}</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-border" aria-hidden="true">
                  <div style={{ width: `${100 * current / target}%` }} className={`h-full rounded-full ${done ? "bg-success" : "bg-accent"}`} />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
