import { LegalPage } from "@/components/legal-page";
import { getT } from "@/lib/i18n/server";
import { LEGAL } from "@/lib/i18n/legal";

export async function generateMetadata() {
  const { lang } = await getT();
  return { title: LEGAL[lang].privacy.title };
}

export default async function PrivacyPage() {
  const { lang } = await getT();
  return <LegalPage doc={LEGAL[lang].privacy} other={{ href: "/terms", label: LEGAL[lang].terms.title }} />;
}
