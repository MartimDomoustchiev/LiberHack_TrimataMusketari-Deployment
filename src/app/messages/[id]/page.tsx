import Link from "next/link";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getOptionalUser, requireOnboarded } from "@/lib/session";
import { shownAvatar, shownName } from "@/lib/anonymous";
import { ReportButton } from "@/components/report-button";

import { ActionForm } from "@/components/action-form";
import { sendMessage } from "@/app/actions/social";
import { Avatar, Card, input, label, textLink } from "@/components/ui";
import type { Message } from "@/lib/types";

import { formatMoment } from "@/lib/dates";
import { getT } from "@/lib/i18n/server";

const UUID = /^[0-9a-f-]{36}$/i;

/** Cached per request: the page and its metadata both need the other person. */
const loadPartner = cache(async (id: string) => {
  if (!UUID.test(id)) return null;
  const { supabase } = await getOptionalUser();
  const { data } = await supabase.from("profiles").select("id, full_name, company_name, role, is_anonymous, avatar_path").eq("id", id).maybeSingle();
  return data;
});

export async function generateMetadata({ params }: PageProps<"/messages/[id]">) {
  const [{ id }, { t }] = await Promise.all([params, getT()]);
  return { title: (await loadPartner(id)) ? t.titles.conversation : t.titles.notFound };
}

export default async function ThreadPage({ params }: PageProps<"/messages/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const { supabase, user } = await requireOnboarded();
  const { t } = await getT();
  const M = t.messages;
  const partner = await loadPartner(id);
  if (!partner) notFound();

  const { data: messages } = await supabase
    .from("messages")
    .select("*")
    .or(`and(sender_id.eq.${user.id},recipient_id.eq.${id}),and(sender_id.eq.${id},recipient_id.eq.${user.id})`)
    .order("created_at")
    .returns<Message[]>();

  const title = partner.role === "employer" && partner.company_name ? `${partner.full_name} · ${partner.company_name}` : shownName(partner, user.id, t.common.anonymousProfile);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="mb-6 flex items-center gap-4">
        <Avatar name={title} size={56} src={shownAvatar(partner, user.id)} />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
          <div className="flex flex-wrap items-center gap-x-4">
            <Link href={`/profile/${id}`} className={`${textLink} text-sm font-bold text-brand hover:underline`}>
              {M.viewProfile}
            </Link>
            <ReportButton
              reportedId={id}
              target="message"
              labels={{ button: t.report.button, title: t.report.title, reason: t.report.reason, placeholder: t.report.placeholder, submit: t.report.submit, sending: t.report.sending }}
            />
          </div>
        </div>
      </div>
      <ul className="space-y-2" aria-label={M.conversation}>
        {(messages ?? []).map((m) => {
          const mine = m.sender_id === user.id;
          return (
            <li key={m.id} className={mine ? "flex justify-end" : "flex justify-start"}>
              <div className={`max-w-[80%] whitespace-pre-wrap rounded-3xl px-4 py-2.5 text-sm shadow-card ${mine ? "rounded-br-md bg-brand text-brand-fg" : "rounded-bl-md border border-border bg-surface"}`}>
                {m.body}
                <p className={`mt-1 text-xs ${mine ? "opacity-70" : "text-muted"}`}>{formatMoment(t.locale, m.created_at)}</p>
              </div>
            </li>
          );
        })}
        {(messages ?? []).length === 0 && <p className="text-sm text-muted">{M.none}</p>}
      </ul>
      <Card className="sticky bottom-3 z-10 shadow-lift">
        <ActionForm action={sendMessage} submitLabel={t.common.send} pendingLabel={t.common.sending} resetOnSuccess>
          <input type="hidden" name="recipient_id" value={id} />
          <div>
            <label htmlFor="body" className={label}>{M.reply}</label>
            <textarea id="body" name="body" rows={2} maxLength={2000} required className={input} />
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
