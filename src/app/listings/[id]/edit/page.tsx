import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Pencil } from "lucide-react";
import { ListingForm } from "@/components/listing-form";
import { Card, PageHeader, textLink } from "@/components/ui";
import { requireOnboarded } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { LISTING_COLUMNS, type Listing } from "@/lib/listings";
import { hasCompany } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.jobs.editTitle };
}

export default async function EditListingPage({ params }: PageProps<"/listings/[id]/edit">) {
  const [{ id }, { t }, { supabase, user, profile }] = await Promise.all([params, getT(), requireOnboarded()]);
  if (!hasCompany(profile)) redirect("/company/settings");
  if (!UUID.test(id)) notFound();
  const { data: l } = await supabase.from("listings").select(LISTING_COLUMNS).eq("id", id).eq("employer_id", user.id).maybeSingle<Listing>();
  if (!l) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/company" className={`${textLink} gap-1.5 text-sm font-semibold text-muted hover:text-heading`}>
        <ArrowLeft size={16} aria-hidden="true" /> {t.jobs.backToListings}
      </Link>
      <div className="mt-4">
        <PageHeader icon={Pencil} tone="flame" title={t.jobs.editTitle} subtitle={l.title} />
      </div>
      <Card>
        <ListingForm t={t} listing={l} />
      </Card>
    </div>
  );
}
