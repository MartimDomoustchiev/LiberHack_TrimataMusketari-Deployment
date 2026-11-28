import Link from "next/link";
import { ArrowLeft, Building2 } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { Card, PageHeader, hint, input, label, textLink } from "@/components/ui";
import { changeCompany } from "@/app/actions/profile";
import { COMPANY_ABOUT_MAX, COMPANY_WEBSITE_MAX, loadCompanyExtras, websiteLabel } from "@/lib/company";
import { requireOnboarded } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { hasCompany } from "@/lib/types";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.jobs.companyEdit };
}

/**
 * Company settings: the company name, what the company does and its website. This is where a company is added,
 * changed or removed (an empty name removes it); Settings only links here. About and website show on the company's
 * listings, and they are left out of the form until migration 74 has created the columns.
 */
export default async function CompanySettingsPage() {
  const [{ t }, { supabase, user, profile }] = await Promise.all([getT(), requireOnboarded()]);
  const S = t.settings;
  const extras = await loadCompanyExtras(supabase, user.id);
  const owner = hasCompany(profile);

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Link href={owner ? "/company" : "/internships"} className={`${textLink} gap-1.5 text-sm font-semibold text-muted hover:text-heading`}>
        <ArrowLeft size={16} aria-hidden="true" /> {owner ? t.jobs.backToListings : t.messages.backToJobs}
      </Link>
      <PageHeader icon={Building2} tone="flame" title={t.jobs.companyEdit} subtitle={S.companySub} />
      <Card>
        <ActionForm
          action={changeCompany}
          submitLabel={S.companySave}
          pendingLabel={t.common.saving}
          successExtra={
            <Link href="/company" className={`${textLink} text-sm font-bold text-brand`}>
              {S.companyGo} →
            </Link>
          }
        >
          <div>
            <label htmlFor="company-name" className={label}>{S.companyLabel}</label>
            <input id="company-name" name="company_name" defaultValue={profile.company_name} maxLength={100} autoComplete="organization" className={input} />
            <p className={hint}>{S.companyHint}</p>
          </div>
          {extras && (
            <>
              <div>
                <label htmlFor="company-about" className={label}>{S.companyAbout}</label>
                <textarea id="company-about" name="company_about" rows={5} defaultValue={extras.about} maxLength={COMPANY_ABOUT_MAX} className={input} />
                <p className={hint}>{S.companyAboutHint}</p>
              </div>
              <div>
                <label htmlFor="company-website" className={label}>{S.companyWebsite}</label>
                <input id="company-website" name="company_website" type="text" inputMode="url" autoComplete="url" defaultValue={extras.website} maxLength={COMPANY_WEBSITE_MAX} className={input} />
                <p className={hint}>{S.companyWebsiteHint}</p>
              </div>
            </>
          )}
        </ActionForm>
        {extras?.website && (
          <a href={extras.website} target="_blank" rel="noopener noreferrer" className={`${textLink} mt-4 text-sm font-semibold`}>
            {websiteLabel(extras.website)}
          </a>
        )}
      </Card>
    </div>
  );
}
