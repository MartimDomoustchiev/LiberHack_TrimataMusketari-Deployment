import "server-only";
import { cookies } from "next/headers";
import { DICTS, type Dict, type Lang } from "./dictionaries";
import { formatDay } from "@/lib/dates";
import { mobileContext } from "@/lib/mobile-context";

export type { Dict, Lang };

/** Language from the "lang" cookie (or the phone app's setting). Bulgarian is the default. */
export async function getLang(): Promise<Lang> {
  const mobile = mobileContext();
  if (mobile) return mobile.lang;
  const value = (await cookies()).get("lang")?.value;
  return value === "en" ? "en" : "bg";
}

export async function getT(): Promise<{ lang: Lang; t: Dict }> {
  const lang = await getLang();
  return { lang, t: DICTS[lang] };
}

export function formatDate(t: Dict, iso: string): string {
  return formatDay(t.locale, iso);
}
