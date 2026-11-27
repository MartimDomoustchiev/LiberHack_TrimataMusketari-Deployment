import "server-only";
import { cookies } from "next/headers";
import { DICTS, type Dict, type Lang } from "./dictionaries";

export type { Dict, Lang };

/** Language from the "lang" cookie. Bulgarian is the default. */
export async function getLang(): Promise<Lang> {
  const value = (await cookies()).get("lang")?.value;
  return value === "en" ? "en" : "bg";
}

export async function getT(): Promise<{ lang: Lang; t: Dict }> {
  const lang = await getLang();
  return { lang, t: DICTS[lang] };
}

export function formatDate(t: Dict, iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(t.locale, { day: "numeric", month: "short", year: "numeric" });
}
