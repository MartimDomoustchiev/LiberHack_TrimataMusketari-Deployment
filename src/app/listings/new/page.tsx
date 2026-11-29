import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ClipboardList } from "lucide-react";
import { ListingForm } from "@/components/listing-form";
import { Card, PageHeader, textLink } from "@/components/ui";
import { requireOnboarded } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { hasCompany } from "@/lib/types";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.jobs.newTitle };
}

export default async function NewListingPage() {
  const [{ t }, { profile }] = await Promise.all([getT(), requireOnboarded()]);
  if (!hasCompany(profile)) redirect("/company/settings"); // add a company first
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/company" className={`${textLink} gap-1.5 text-sm font-semibold text-muted hover:text-heading`}>
        <ArrowLeft size={16} aria-hidden="true" /> {t.jobs.backToListings}
      </Link>
      <div className="mt-4">
        <PageHeader icon={ClipboardList} tone="flame" title={t.jobs.newTitle} subtitle={t.jobs.newSub} />
      </div>
      <Card>
        <ListingForm t={t} />
      </Card>
    </div>
  );
}
