import { ActionForm } from "@/components/action-form";
import { Composer, GrowTextarea } from "@/components/composer";
import { ThreadBubbles } from "@/components/thread-bubbles";
import { label } from "@/components/ui";
import { sendMessage } from "@/app/actions/social";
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
      <ThreadBubbles messages={messages} me={me} locale={t.locale} label={C.thread} emptyText={C.threadEmpty} />
      <Composer>
        <ActionForm action={sendMessage} submitLabel={C.send} pendingLabel={C.sending} resetOnSuccess>
          <input type="hidden" name="recipient_id" value={recipientId} />
          <input type="hidden" name="company_id" value={companyId} />
          {listingId && <input type="hidden" name="listing_id" value={listingId} />}
          <div>
            <label htmlFor="body" className={label}>{C.reply}</label>
            <GrowTextarea id="body" name="body" maxLength={2000} required />
          </div>
        </ActionForm>
      </Composer>
    </div>
  );
}
