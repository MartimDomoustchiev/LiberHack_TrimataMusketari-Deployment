import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { CompanyThread } from "@/components/company-thread";
import { Avatar, textLink } from "@/components/ui";
import { requireOnboarded } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import type { Message } from "@/lib/types";
import "@/styles/jobs.css";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.messages, robots: { index: false, follow: false } };
}

/**
 * A candidate's conversation with one company (the messages carry the company). A reply goes to the owner who wrote
 * last, so it reaches the company's owners. The candidate cannot read the company row, so the name comes from the
 * listing the conversation is about.
 */
export default async function CandidateCompanyThreadPage({ params }: PageProps<"/messages/c/[companyId]">) {
  const [{ companyId }, { t }, { supabase, user }] = await Promise.all([params, getT(), requireOnboarded()]);
  if (!UUID.test(companyId)) notFound();
  const { data } = await supabase.from("messages")
    .select("id, sender_id, recipient_id, body, created_at, listing_id, company_id")
    .eq("company_id", companyId).or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
    .order("created_at").returns<Message[]>();
  const messages = data ?? [];
  if (messages.length === 0) notFound();

  const lastFromOwner = [...messages].reverse().find((m) => m.sender_id !== user.id);
  const recipient = lastFromOwner?.sender_id ?? messages[messages.length - 1].recipient_id;
  const listingId = [...messages].reverse().find((m) => m.listing_id)?.listing_id ?? null;
  let title = t.messages.title;
  if (listingId) {
    const { data: listing } = await supabase.from("listings").select("company").eq("id", listingId).maybeSingle();
    if (listing?.company) title = listing.company;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/messages" className={`${textLink} gap-1.5 text-sm font-semibold text-muted hover:text-heading`}>
        <ArrowLeft size={14} aria-hidden="true" /> {t.messages.title}
      </Link>
      <div className="flex items-center gap-4">
        <span className="jb-logo inline-flex shrink-0"><Avatar name={title} size={56} /></span>
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
      </div>
      <CompanyThread t={t} messages={messages} me={user.id} recipientId={recipient} companyId={companyId} listingId={listingId} />
    </div>
  );
}
