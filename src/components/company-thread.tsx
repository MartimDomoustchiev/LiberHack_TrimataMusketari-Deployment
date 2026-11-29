import { ActionForm } from "@/components/action-form";
import { Card, input, label } from "@/components/ui";
import { sendMessage } from "@/app/actions/social";
import { formatMoment } from "@/lib/dates";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { Message } from "@/lib/types";

/**
 * One conversation between a candidate and a company, as the company's owners and the candidate see it. The messages
 * are the ones of that company (company_id), so every owner sees the same thread. The form sends the message as the
 * person who is signed in; the database checks that the recipient and the company belong together.
 */
export function CompanyThread({ t, messages, me, recipientId, companyId, listingId }: {
  t: Dict;
  messages: Message[];
  me: string;
  recipientId: string;
  companyId: string;
  listingId?: string | null;
}) {
  const C = t.companies;
  return (
    <div className="space-y-4">
      <ul className="space-y-2" aria-label={C.thread}>
        {messages.map((m) => {
          const mine = m.sender_id === me;
          return (
            <li key={m.id} className={mine ? "flex justify-end" : "flex justify-start"}>
              <div className={`max-w-[80%] whitespace-pre-wrap rounded-3xl px-4 py-2.5 text-sm shadow-card ${mine ? "rounded-br-md bg-brand text-brand-fg" : "rounded-bl-md border border-border bg-surface"}`}>
                {m.body}
                <p className={`mt-1 text-xs ${mine ? "opacity-70" : "text-muted"}`}>{formatMoment(t.locale, m.created_at)}</p>
              </div>
            </li>
          );
        })}
        {messages.length === 0 && <p className="text-sm text-muted">{C.threadEmpty}</p>}
      </ul>
      <Card className="sticky bottom-3 z-10 shadow-lift">
        <ActionForm action={sendMessage} submitLabel={C.send} pendingLabel={C.sending} resetOnSuccess>
          <input type="hidden" name="recipient_id" value={recipientId} />
          <input type="hidden" name="company_id" value={companyId} />
          {listingId && <input type="hidden" name="listing_id" value={listingId} />}
          <div>
            <label htmlFor="body" className={label}>{C.reply}</label>
            <textarea id="body" name="body" rows={2} maxLength={2000} required className={input} />
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
