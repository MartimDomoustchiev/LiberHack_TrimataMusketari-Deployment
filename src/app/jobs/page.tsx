// owner: Denislav, task DEN-7
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { isV3Enabled } from "@/lib/contracts/flags";
import { getT } from "@/lib/i18n/server";
import { requireOnboarded } from "@/lib/session";

/** Show the jobs area when v3 is enabled. */
export default async function JobsPage() {
  if (!isV3Enabled()) notFound();
  await requireOnboarded();
  const { lang, t } = await getT();
  const subtitle = lang === "bg"
    ? "Тук ще виждаш предложения за работа."
    : "Job suggestions will appear here.";
  return <PageHeader title={t.nav.jobs} subtitle={subtitle} />;
}
