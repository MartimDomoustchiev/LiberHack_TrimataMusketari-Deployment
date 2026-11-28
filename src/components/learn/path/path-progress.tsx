import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { btn } from "@/components/ui";
import type { LessonCounts } from "@/lib/learn/path-view";

export function LessonProgress({ done, total, label }: LessonCounts & { label: string }) {
  return (
    <div>
      <p className="text-sm font-semibold text-muted">{label}</p>
      {total > 0 && (
        <progress
          aria-label={label}
          value={done}
          max={total}
          className="mt-2 block h-2 w-full appearance-none overflow-hidden rounded-full bg-border [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-lagoon [&::-moz-progress-bar]:bg-lagoon"
        />
      )}
    </div>
  );
}

export function ContinueLink({ lessonId, label }: { lessonId: string; label: string }) {
  return (
    <Link href={`/learn/${lessonId}`} prefetch={false} className={`${btn} min-h-11 w-full shrink-0 sm:w-auto`}>
      {label} <ArrowRight size={16} aria-hidden="true" />
    </Link>
  );
}
