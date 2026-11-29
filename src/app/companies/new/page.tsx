import Link from "next/link";
import { Building2 } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { Card, PageHeader, hint, input, label, textLink } from "@/components/ui";
import { createCompany } from "@/app/actions/companies";
import { COMPANY_ABOUT_MAX, COMPANY_WEBSITE_MAX } from "@/lib/company";
import { requireOnboarded } from "@/lib/session";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.companies.newTitle };
}

export default async function NewCompanyPage() {
  const [{ t }] = await Promise.all([getT(), requireOnboarded()]);
  const C = t.companies;
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Link href="/companies" className={`${textLink} text-sm font-semibold text-muted hover:text-heading`}>← {C.back}</Link>
      <PageHeader icon={Building2} tone="flame" title={C.newTitle} subtitle={C.newSub} />
      <Card>
        <ActionForm action={createCompany} submitLabel={C.create} pendingLabel={t.common.saving} className="space-y-4">
          <div>
            <label htmlFor="name" className={label}>{C.name}</label>
            <input id="name" name="name" required maxLength={100} className={input} />
          </div>
          <div>
            <label htmlFor="about" className={label}>{C.about}</label>
            <textarea id="about" name="about" rows={4} maxLength={COMPANY_ABOUT_MAX} className={input} />
            <p className={hint}>{C.aboutHint}</p>
          </div>
          <div>
            <label htmlFor="website" className={label}>{C.website}</label>
            <input id="website" name="website" type="text" inputMode="url" maxLength={COMPANY_WEBSITE_MAX} className={input} />
            <p className={hint}>{C.websiteHint}</p>
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
