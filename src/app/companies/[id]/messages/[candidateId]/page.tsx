import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { CompanyThread } from "@/components/company-thread";
import { Avatar, textLink } from "@/components/ui";
import { getCompany } from "@/lib/companies";
import { requireOnboarded } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import type { Message } from "@/lib/types";
import "@/styles/jobs.css";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.companies.thread, robots: { index: false, follow: false } };
}

/** One candidate's conversation with the company, for every owner of the company. */
export default async function CompanyThreadPage({ params }: PageProps<"/companies/[id]/messages/[candidateId]">) {
  const [{ id, candidateId }, { t }, { supabase, user }] = await Promise.all([params, getT(), requireOnboarded()]);
  if (!UUID.test(id) || !UUID.test(candidateId)) notFound();
  const company = await getCompany(supabase, id);
  if (!company) notFound();
  const { data: person } = await supabase.from("profiles").select("id, full_name, avatar_path").eq("id", candidateId).maybeSingle();
  if (!person) notFound();
  const { data } = await supabase.from("messages")
    .select("id, sender_id, recipient_id, body, created_at, listing_id, company_id")
    .eq("company_id", id)
    .or(`sender_id.eq.${candidateId},recipient_id.eq.${candidateId}`)
    .order("created_at").returns<Message[]>();
  const messages = data ?? [];
  const lastListing = [...messages].reverse().find((m) => m.listing_id)?.listing_id ?? null;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href={`/companies/${id}/messages`} className={`${textLink} gap-1.5 text-sm font-semibold text-muted hover:text-heading`}>
        <ArrowLeft size={14} aria-hidden="true" /> {t.companies.candidateBack}
      </Link>
      <div className="flex items-center gap-4">
        <span className="jb-logo inline-flex shrink-0"><Avatar name={person.full_name} size={56} /></span>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold sm:text-3xl">{person.full_name}</h1>
          <p className="text-sm text-muted">{company.name}</p>
        </div>
      </div>
      <CompanyThread t={t} messages={messages} me={user.id} recipientId={candidateId} companyId={id} listingId={lastListing} />
    </div>
  );
}
