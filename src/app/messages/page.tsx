import Link from "next/link";
import { requireOnboarded } from "@/lib/session";
import { shownName } from "@/lib/anonymous";

import { ArrowLeft, BriefcaseBusiness, MessageCircle } from "lucide-react";
import { Avatar, Card, EmptyState, PageHeader, textLink } from "@/components/ui";
import { InviteScene } from "@/components/invite-scene";
import { conversationListings } from "@/lib/messages";
import type { Message } from "@/lib/types";
import { myCompanyIds } from "@/lib/companies";

import { formatDate, getT } from "@/lib/i18n/server";
import "@/styles/jobs.css";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.messages };
}

export default async function MessagesPage() {
  const { supabase, user } = await requireOnboarded();
  const mine = new Set(await myCompanyIds(supabase)); // the companies this person owns
  const isOwner = mine.size > 0; // owns companies: the back link goes to Companies
  const { t } = await getT();
  const M = t.messages;
  const { data: messages } = await supabase
    .from("messages")
    .select("*")
    .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
    .order("created_at", { ascending: false })
    .limit(200)
    .returns<Message[]>();

  // a conversation with a company (messages carry company_id) is one row per company for a candidate; the people
  // of a company that I own are listed under their own conversation as before
  const keyOf = (m: Message) => {
    if (m.company_id && !mine.has(m.company_id)) return `c:${m.company_id}`;
    return m.sender_id === user.id ? m.recipient_id : m.sender_id;
  };
  const latest = new Map<string, Message>();
  for (const m of messages ?? []) {
    const key = keyOf(m);
    if (!latest.has(key)) latest.set(key, m);
  }
  const partnerIds = [...latest.keys()];
  const personIds = partnerIds.filter((k) => !k.startsWith("c:"));
  const companyNames = new Map<string, string>();
  const companyListingIds = [...latest.values()].filter((m) => m.company_id && !mine.has(m.company_id) && m.listing_id).map((m) => m.listing_id!);
  if (companyListingIds.length) {
    const { data: lst } = await supabase.from("listings").select("id, company, company_id").in("id", companyListingIds);
    for (const l of lst ?? []) if (l.company_id && l.company) companyNames.set(`c:${l.company_id}`, l.company);
  }
  const [{ data: partners }, about] = await Promise.all([
    personIds.length
      ? supabase.from("profiles").select("id, full_name, company_name, role, is_anonymous").in("id", personIds)
      : Promise.resolve({ data: [] }),
    conversationListings(supabase, user.id, isOwner, personIds, messages ?? []),
  ]);
  const nameOf = (id: string) => {
    if (id.startsWith("c:")) return companyNames.get(id) ?? M.someone;
    const p = (partners ?? []).find((x) => x.id === id);
    return p ? (p.company_name ? `${p.full_name} · ${p.company_name}` : shownName(p, user.id, t.common.anonymousProfile)) : M.someone;
  };

  return (
    <div>
      {/* messages live in the job section: back to the board, or to My company */}
      <Link href={isOwner ? "/companies" : "/internships"} className={`${textLink} mb-4 gap-1.5 text-sm font-semibold text-muted hover:text-heading`}>
        <ArrowLeft size={14} aria-hidden="true" /> {isOwner ? M.backToListings : M.backToJobs}
      </Link>
      <PageHeader icon={MessageCircle} tone="peach" title={M.title} subtitle={M.sub} />
      {partnerIds.length === 0 ? (
        <InviteScene><EmptyState icon={MessageCircle} tone="peach" title={M.emptyTitle} body={M.emptyBody} href={isOwner ? "/companies" : "/internships"} cta={isOwner ? M.backToListings : M.backToJobs} /></InviteScene>
      ) : (
        <ul className="stagger space-y-2">
          {partnerIds.map((id) => {
            const m = latest.get(id)!;
            const listing = about.get(id);
            return (
              <li key={id}>
                <Link href={id.startsWith("c:") ? `/messages/c/${id.slice(2)}` : listing ? `/messages/${id}?listing=${listing.id}` : `/messages/${id}`} className="block rounded-2xl">
                  <Card className="jb-row flex items-center gap-4 hover:border-brand">
                    <span className="jb-logo inline-flex shrink-0"><Avatar name={nameOf(id)} size={48} /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <p className="min-w-0 font-bold wrap-anywhere text-heading">{nameOf(id)}</p>
                        <p className="shrink-0 text-xs text-muted">{formatDate(t, m.created_at)}</p>
                      </div>
                      {listing && (
                        <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs font-semibold text-lagoon-ink">
                          <BriefcaseBusiness size={13} className="shrink-0" aria-hidden="true" />
                          <span className="truncate">{M.about(listing.title)}</span>
                        </p>
                      )}
                      <p className="mt-0.5 truncate text-sm text-muted">
                        {m.sender_id === user.id ? M.you : ""}
                        {m.body}
                      </p>
                    </div>
                    {m.sender_id !== user.id && (
                      <>
                        <span className="jb-dot jb-pop" style={{ width: "0.7rem", height: "0.7rem" }} aria-hidden="true" />
                        <span className="sr-only">{M.latestFromThem}</span>
                      </>
                    )}
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
