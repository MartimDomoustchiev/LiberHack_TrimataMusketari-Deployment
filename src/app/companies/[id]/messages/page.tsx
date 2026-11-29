import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageCircle } from "lucide-react";
import { Avatar, Card, EmptyState, PageHeader, textLink } from "@/components/ui";
import { InviteScene } from "@/components/invite-scene";
import { getCompany } from "@/lib/companies";
import { requireOnboarded } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { formatDate } from "@/lib/i18n/server";
import type { Message } from "@/lib/types";
import "@/styles/jobs.css";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.companies.messages, robots: { index: false, follow: false } };
}

/** The candidates who wrote to this company, one row each with the newest message (every owner sees them). */
export default async function CompanyMessagesPage({ params }: PageProps<"/companies/[id]/messages">) {
  const [{ id }, { t }, { supabase, user }] = await Promise.all([params, getT(), requireOnboarded()]);
  if (!UUID.test(id)) notFound();
  const company = await getCompany(supabase, id);
  if (!company) notFound();
  const C = t.companies;

  const { data } = await supabase.from("messages")
    .select("id, sender_id, recipient_id, body, created_at, listing_id, company_id")
    .eq("company_id", id).order("created_at", { ascending: false }).limit(300).returns<Message[]>();
  const latest = new Map<string, Message>();
  for (const m of data ?? []) {
    const person = m.sender_id === user.id ? m.recipient_id : m.sender_id;
    if (person === user.id) continue;
    if (!latest.has(person)) latest.set(person, m);
  }
  const people = [...latest.keys()];
  const { data: profiles } = people.length
    ? await supabase.from("profiles").select("id, full_name, avatar_path").in("id", people)
    : { data: [] as { id: string; full_name: string; avatar_path: string | null }[] };
  const names = new Map((profiles ?? []).map((p) => [p.id, p]));

  return (
    <div className="space-y-6">
      <Link href={`/companies/${id}`} className={`${textLink} gap-1.5 text-sm font-semibold text-muted hover:text-heading`}>
        <ArrowLeft size={16} aria-hidden="true" /> {company.name}
      </Link>
      <PageHeader icon={MessageCircle} tone="peach" title={C.candidates} subtitle={company.name} />
      {people.length === 0 ? (
        <InviteScene><EmptyState icon={MessageCircle} tone="peach" title={C.noCandidates} body={C.noCandidatesBody} /></InviteScene>
      ) : (
        <ul className="stagger space-y-2">
          {people.map((person) => {
            const m = latest.get(person)!;
            const p = names.get(person);
            const name = p?.full_name ?? "—";
            return (
              <li key={person}>
                <Link href={`/companies/${id}/messages/${person}`} className="block rounded-2xl">
                  <Card className="jb-row flex items-center gap-4 hover:border-brand">
                    <span className="jb-logo inline-flex shrink-0"><Avatar name={name} size={48} /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <p className="font-bold text-heading">{name}</p>
                        <p className="text-xs text-muted">{formatDate(t, m.created_at)}</p>
                      </div>
                      <p className="mt-0.5 truncate text-sm text-muted">{m.sender_id === user.id ? t.messages.you : ""}{m.body}</p>
                    </div>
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
