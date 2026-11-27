import Link from "next/link";
import { requireOnboarded } from "@/lib/session";
import { MessageCircle } from "lucide-react";
import { Avatar, Card, EmptyState, PageHeader } from "@/components/ui";
import type { Message } from "@/lib/types";

export const metadata = { title: "Messages" };

export default async function MessagesPage() {
  const { supabase, user } = await requireOnboarded();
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
  const { data: partners } = partnerIds.length
    ? await supabase.from("profiles").select("id, full_name, company_name, role").in("id", partnerIds)
    : { data: [] };
  const nameOf = (id: string) => {
    const p = (partners ?? []).find((x) => x.id === id);
    return p ? (p.role === "employer" && p.company_name ? `${p.full_name} · ${p.company_name}` : p.full_name) : "Someone";
  };

  return (
    <div>
      <PageHeader icon={MessageCircle} tone="peach" title="Messages" subtitle="Employers start conversations. You can reply to anyone who writes to you." />
      {partnerIds.length === 0 ? (
        <EmptyState icon={MessageCircle} tone="peach" title="No messages yet" body="When an employer writes to you (or you write to a candidate), the conversation shows up here." />
      ) : (
        <ul className="space-y-2">
          {partnerIds.map((id) => {
            const m = latest.get(id)!;
            return (
              <li key={id}>
                <Link href={`/messages/${id}`}>
                  <Card className="flex items-center gap-4 transition hover:-translate-y-0.5 hover:border-brand hover:shadow-lift">
                    <Avatar name={nameOf(id)} size={48} />
                    <div className="min-w-0 flex-1">
                      <div className="flex justify-between gap-3">
                        <p className="font-bold text-heading">{nameOf(id)}</p>
                        <p className="shrink-0 text-xs text-muted">{new Date(m.created_at).toLocaleDateString()}</p>
                      </div>
                      <p className="mt-0.5 truncate text-sm text-muted">
                        {m.sender_id === user.id ? "You: " : ""}
                        {m.body}
                      </p>
                    </div>
                    {m.sender_id !== user.id && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-accent" aria-label="Latest message is from them" />}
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
