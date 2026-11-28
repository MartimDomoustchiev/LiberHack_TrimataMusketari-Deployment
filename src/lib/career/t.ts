import "server-only";
import { getT, type Dict, type Lang } from "@/lib/i18n/server";
import { careerBg, careerEn, type CareerDict } from "@/lib/i18n/career";

/** The site's dictionary plus the profile & jobs texts, in the language from the cookie (or the phone app). */
export async function getCareerT(): Promise<{ lang: Lang; t: Dict; c: CareerDict }> {
  const { lang, t } = await getT();
  return { lang, t, c: lang === "bg" ? careerBg : careerEn };
}
