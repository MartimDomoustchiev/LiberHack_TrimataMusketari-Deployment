import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOnboarded } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { sendMessage } from "@/app/actions/social";
import { Card, PageHeader, input, label } from "@/components/ui";
import type { Message } from "@/lib/types";

export default async function ThreadPage({ params }: PageProps<"/messages/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const { supabase, user } = await requireOnboarded();
  const { data: partner } = await supabase.from("profiles").select("id, full_name, company_name, role").eq("id", id).maybeSingle();
  if (!partner) notFound();

  const { data: messages } = await supabase
    .from("messages")
    .select("*")
    .or(`and(sender_id.eq.${user.id},recipient_id.eq.${id}),and(sender_id.eq.${id},recipient_id.eq.${user.id})`)
    .order("created_at")
    .returns<Message[]>();

  const title = partner.role === "employer" && partner.company_name ? `${partner.full_name} · ${partner.company_name}` : partner.full_name;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={title} action={<Link href={`/profile/${id}`} className="text-sm font-semibold text-brand">View profile</Link>} />
      <ul className="space-y-2" aria-label="Conversation">
        {(messages ?? []).map((m) => {
          const mine = m.sender_id === user.id;
          return (
            <li key={m.id} className={mine ? "flex justify-end" : "flex justify-start"}>
              <div className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-sm ${mine ? "bg-brand text-brand-fg" : "border border-border bg-surface"}`}>
                {m.body}
                <p className={`mt-1 text-[10px] ${mine ? "opacity-70" : "text-muted"}`}>{new Date(m.created_at).toLocaleString()}</p>
              </div>
            </li>
          );
        })}
        {(messages ?? []).length === 0 && <p className="text-sm text-muted">No messages yet.</p>}
      </ul>
      <Card>
        <ActionForm action={sendMessage} submitLabel="Send" pendingLabel="Sending…" resetOnSuccess>
          <input type="hidden" name="recipient_id" value={id} />
          <div>
            <label htmlFor="body" className={label}>Reply</label>
            <textarea id="body" name="body" rows={3} maxLength={2000} required className={input} />
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
