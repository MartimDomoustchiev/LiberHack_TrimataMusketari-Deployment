// owner: Aleksandar, task ALE-3
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { isV3Enabled } from "@/lib/contracts/flags";
import { getT } from "@/lib/i18n/server";
import { requireOnboarded } from "@/lib/session";

/** Show the learning area when v3 is enabled. */
export default async function LearnPage() {
  if (!isV3Enabled()) notFound();
  await requireOnboarded();
  const { lang, t } = await getT();
  const subtitle = lang === "bg"
    ? "Тук ще виждаш уроците си."
    : "Your lessons will appear here.";
  return <PageHeader title={t.nav.learn} subtitle={subtitle} />;
}
