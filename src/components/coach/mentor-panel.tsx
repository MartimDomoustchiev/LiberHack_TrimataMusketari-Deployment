// owner: Martin, task MAR-1
import type { Lang } from "@/lib/i18n/dictionaries";

/** Reserve space for mentor feedback after a lesson or exercise. */
export function MentorPanel({ lang }: { lessonId: string; attemptId?: string | null; lang: Lang }) {
  const message = lang === "bg"
    ? "Тук ще виждаш обратна връзка от ментора."
    : "Feedback from your mentor will appear here.";
  return <p className="text-sm">{message}</p>;
}
