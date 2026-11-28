// owner: Martin, task MAR-3
import type { Lang } from "@/lib/i18n/dictionaries";

/** Reserve space for the chapter interview entry point. */
export function InterviewGate({ lang }: { chapterId: string; lang: Lang }) {
  const message = lang === "bg"
    ? "Интервюто за тази глава ще е достъпно тук."
    : "Your chapter interview will be available here.";
  return <p className="text-sm">{message}</p>;
}
