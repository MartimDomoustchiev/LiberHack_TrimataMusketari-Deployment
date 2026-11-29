import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Pencil } from "lucide-react";
import { ListingForm } from "@/components/listing-form";
import { Card, PageHeader, textLink } from "@/components/ui";
import { getCompany } from "@/lib/companies";
import { LISTING_COLUMNS, type Listing } from "@/lib/listings";
import { requireOnboarded } from "@/lib/session";
import { getT } from "@/lib/i18n/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.jobs.editTitle };
}

export default async function EditCompanyListingPage({ params }: PageProps<"/companies/[id]/listings/[listingId]/edit">) {
  const [{ id, listingId }, { t }, { supabase }] = await Promise.all([params, getT(), requireOnboarded()]);
  if (!UUID.test(id) || !UUID.test(listingId)) notFound();
  const company = await getCompany(supabase, id);
  if (!company) notFound();
  const { data: l } = await supabase.from("listings").select(LISTING_COLUMNS).eq("id", listingId).eq("company_id", id).maybeSingle<Listing>();
  if (!l) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/companies/${id}`} className={`${textLink} gap-1.5 text-sm font-semibold text-muted hover:text-heading`}>
        <ArrowLeft size={16} aria-hidden="true" /> {company.name}
      </Link>
      <div className="mt-4">
        <PageHeader icon={Pencil} tone="flame" title={t.jobs.editTitle} subtitle={l.title} />
      </div>
      <Card>
        <ListingForm t={t} listing={l} companyId={id} />
      </Card>
    </div>
  );
}
