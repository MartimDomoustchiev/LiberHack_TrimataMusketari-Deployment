// owner: Denislav, task DEN-2
import type { Compat } from "@/lib/contracts";
import type { Lang } from "@/lib/i18n/dictionaries";

/** Reserve space for compatibility when the job has scored requirements. */
export function CompatBar({ compat, lang }: { compat: Compat | null; lang: Lang }) {
  if (!compat) return null;
  const message = lang === "bg" ? "Съвместимостта ще се показва тук." : "Your compatibility will appear here.";
  return <p className="text-sm">{message}</p>;
}
