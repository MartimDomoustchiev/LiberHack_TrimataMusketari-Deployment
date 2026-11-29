import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Settings } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, PageHeader, btnGhost, hint, input, label, textLink } from "@/components/ui";
import { addCompanyOwner, leaveCompany, removeCompanyOwner, updateCompany } from "@/app/actions/companies";
import { COMPANY_ABOUT_MAX, COMPANY_WEBSITE_MAX } from "@/lib/company";
import { getCompany, getOwners } from "@/lib/companies";
import { requireOnboarded } from "@/lib/session";
import { getT } from "@/lib/i18n/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.companies.settings };
}

/** Company settings: name, about and website; the owners; adding an owner with his code; leaving. */
export default async function CompanySettingsPage({ params }: PageProps<"/companies/[id]/settings">) {
  const [{ id }, { t }, { supabase, user }] = await Promise.all([params, getT(), requireOnboarded()]);
  if (!UUID.test(id)) notFound();
  const company = await getCompany(supabase, id);
  if (!company) notFound();
  const owners = await getOwners(supabase, id);
  const C = t.companies;
  const isCreator = company.created_by === user.id;

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Link href={`/companies/${id}`} className={`${textLink} gap-1.5 text-sm font-semibold text-muted hover:text-heading`}>
        <ArrowLeft size={16} aria-hidden="true" /> {company.name}
      </Link>
      <PageHeader icon={Settings} tone="flame" title={C.settings} subtitle={company.name} />

      <Card>
        <ActionForm action={updateCompany} submitLabel={t.common.save} pendingLabel={t.common.saving} className="space-y-4">
          <input type="hidden" name="id" value={id} />
          <div>
            <label htmlFor="name" className={label}>{C.name}</label>
            <input id="name" name="name" required maxLength={100} defaultValue={company.name} className={input} />
          </div>
          <div>
            <label htmlFor="about" className={label}>{C.about}</label>
            <textarea id="about" name="about" rows={4} maxLength={COMPANY_ABOUT_MAX} defaultValue={company.about} className={input} />
            <p className={hint}>{C.aboutHint}</p>
          </div>
          <div>
            <label htmlFor="website" className={label}>{C.website}</label>
            <input id="website" name="website" type="text" inputMode="url" maxLength={COMPANY_WEBSITE_MAX} defaultValue={company.website} className={input} />
            <p className={hint}>{C.websiteHint}</p>
          </div>
        </ActionForm>
      </Card>

      <Card className="space-y-4">
        <div>
          <p className="font-heading text-lg font-bold text-heading">{C.owners}</p>
          <p className={hint}>{C.ownersSub}</p>
        </div>
        <ul className="space-y-2">
          {owners.map((o) => (
            <li key={o.user_id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface-2 px-4 py-3">
              <span className="min-w-0 flex-1 font-semibold text-heading">
                {o.full_name}
              </span>
              {o.is_creator && <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-bold text-brand">{C.creator}</span>}
              {isCreator && !o.is_creator && (
                <form action={removeCompanyOwner.bind(null, id, o.user_id)}>
                  <SubmitButton className={btnGhost}>{C.removeOwner}</SubmitButton>
                </form>
              )}
            </li>
          ))}
        </ul>
        <ActionForm action={addCompanyOwner} submitLabel={C.addOwnerBtn} pendingLabel={t.common.saving} className="space-y-3">
          <input type="hidden" name="id" value={id} />
          <div>
            <label htmlFor="code" className={label}>{C.addOwnerCode}</label>
            <input id="code" name="code" required maxLength={20} autoComplete="off" className={input} />
          </div>
        </ActionForm>
      </Card>

      <Card className="space-y-3">
        <p className={hint}>{C.leaveConfirm}</p>
        <form action={leaveCompany.bind(null, id)}>
          <SubmitButton className={btnGhost}>{C.leave}</SubmitButton>
        </form>
      </Card>
    </div>
  );
}
