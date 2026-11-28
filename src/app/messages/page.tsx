import Link from "next/link";
import { requireOnboarded } from "@/lib/session";
import { shownName } from "@/lib/anonymous";

import { ArrowLeft, BriefcaseBusiness, MessageCircle } from "lucide-react";
import { Avatar, Card, EmptyState, PageHeader, textLink } from "@/components/ui";
import { conversationListings } from "@/lib/messages";
import type { Message } from "@/lib/types";

import { formatDate, getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.messages };
}

export default async function MessagesPage() {
  const { supabase, user, profile } = await requireOnboarded();
  const isEmployer = profile.role === "employer";
  const { t } = await getT();
  const M = t.messages;
  const { data: messages } = await supabase
    .from("messages")
    .select("*")
    .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
    .order("created_at", { ascending: false })
    .limit(200)
    .returns<Message[]>();

  const latest = new Map<string, Message>();
  for (const m of messages ?? []) {
    const partner = m.sender_id === user.id ? m.recipient_id : m.sender_id;
    if (!latest.has(partner)) latest.set(partner, m);
  }
  const partnerIds = [...latest.keys()];
  const [{ data: partners }, about] = await Promise.all([
    partnerIds.length
      ? supabase.from("profiles").select("id, full_name, company_name, role, is_anonymous").in("id", partnerIds)
      : Promise.resolve({ data: [] }),
    conversationListings(supabase, user.id, isEmployer, partnerIds, messages ?? []),
  ]);
  const nameOf = (id: string) => {
    const p = (partners ?? []).find((x) => x.id === id);
    return p ? (p.role === "employer" && p.company_name ? `${p.full_name} · ${p.company_name}` : shownName(p, user.id, t.common.anonymousProfile)) : M.someone;
  };

  return (
    <div>
      {/* messages live in the job section: back to the board, or to the employer's listings */}
      <Link href={isEmployer ? "/listings" : "/internships"} className={`${textLink} mb-4 gap-1.5 text-sm font-semibold text-muted hover:text-heading`}>
        <ArrowLeft size={14} aria-hidden="true" /> {isEmployer ? M.backToListings : M.backToJobs}
      </Link>
      <PageHeader icon={MessageCircle} tone="peach" title={M.title} subtitle={M.sub} />
      {partnerIds.length === 0 ? (
        <EmptyState icon={MessageCircle} tone="peach" title={M.emptyTitle} body={M.emptyBody} href={isEmployer ? "/listings" : "/internships"} cta={isEmployer ? M.backToListings : M.backToJobs} />
      ) : (
        <ul className="space-y-2">
          {partnerIds.map((id) => {
            const m = latest.get(id)!;
            const listing = about.get(id);
            return (
              <li key={id}>
                <Link href={listing ? `/messages/${id}?listing=${listing.id}` : `/messages/${id}`} className="block rounded-2xl">
                  <Card className="flex items-center gap-4 transition hover:-translate-y-0.5 hover:border-brand hover:shadow-lift">
                    <Avatar name={nameOf(id)} size={48} />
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
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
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
