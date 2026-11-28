// owner: Martin, task MAR-2
import type { Lang } from "@/lib/i18n/dictionaries";

/** Reserve space for an exercise attempt's review test. */
export function ReviewTest({ lang }: { attemptId: string; lang: Lang }) {
  const message = lang === "bg" ? "Тестът за преговор ще се появи тук." : "Your review test will appear here.";
  return <p className="text-sm">{message}</p>;
}
