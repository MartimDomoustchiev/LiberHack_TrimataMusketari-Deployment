import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOnboarded } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { sendMessage } from "@/app/actions/social";
import { Avatar, Card, input, label } from "@/components/ui";
import type { Message } from "@/lib/types";

export const metadata = { title: "Conversation" };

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
      <div className="mb-6 flex items-center gap-4">
        <Avatar name={title} size={56} />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
          <Link href={`/profile/${id}`} className="text-sm font-bold text-brand">
            View profile →
          </Link>
        </div>
      </div>
      <ul className="space-y-2" aria-label="Conversation">
        {(messages ?? []).map((m) => {
          const mine = m.sender_id === user.id;
          return (
            <li key={m.id} className={mine ? "flex justify-end" : "flex justify-start"}>
              <div className={`max-w-[80%] whitespace-pre-wrap rounded-3xl px-4 py-2.5 text-sm shadow-card ${mine ? "rounded-br-md bg-brand text-brand-fg" : "rounded-bl-md border border-border bg-surface"}`}>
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
