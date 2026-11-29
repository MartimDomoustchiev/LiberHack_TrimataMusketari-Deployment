import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ClipboardList } from "lucide-react";
import { ListingForm } from "@/components/listing-form";
import { Card, PageHeader, textLink } from "@/components/ui";
import { getCompany } from "@/lib/companies";
import { requireOnboarded } from "@/lib/session";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.jobs.newTitle };
}

export default async function NewCompanyListingPage({ params }: PageProps<"/companies/[id]/listings/new">) {
  const [{ id }, { t }, { supabase }] = await Promise.all([params, getT(), requireOnboarded()]);
  const company = await getCompany(supabase, id);
  if (!company) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/companies/${id}`} className={`${textLink} gap-1.5 text-sm font-semibold text-muted hover:text-heading`}>
        <ArrowLeft size={16} aria-hidden="true" /> {company.name}
      </Link>
      <div className="mt-4">
        <PageHeader icon={ClipboardList} tone="flame" title={t.jobs.newTitle} subtitle={t.jobs.newSub} />
      </div>
      <Card>
        <ListingForm t={t} companyId={id} />
      </Card>
    </div>
  );
}
