import { LegalPage } from "@/components/legal-page";
import { getT } from "@/lib/i18n/server";
import { LEGAL } from "@/lib/i18n/legal";

export async function generateMetadata() {
  const { lang } = await getT();
  return { title: LEGAL[lang].terms.title };
}

export default async function TermsPage() {
  const { lang } = await getT();
  return <LegalPage doc={LEGAL[lang].terms} other={{ href: "/privacy", label: LEGAL[lang].privacy.title }} />;
}
