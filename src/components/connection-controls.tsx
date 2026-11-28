import Link from "next/link";
import { Check, Clock, MessageCircle, UserPlus, X } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { removeConnection, respondToRequest, sendConnectionRequest } from "@/app/actions/network";
import { btn, btnGhost, btnSoft, input } from "@/components/ui";
import type { ConnectionState } from "@/lib/types";
import type { Dict } from "@/lib/i18n/dictionaries";

/** Connect / pending / accept / message buttons for one person. */
export function ConnectionControls({ state, otherId, t, compact = false }: { state: ConnectionState; otherId: string; t: Dict; compact?: boolean }) {
  const N = t.network;

  if (state.kind === "connected") {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/messages/${otherId}`} className={compact ? btnSoft : btn}>
          <MessageCircle size={compact ? 13 : 16} aria-hidden="true" /> {N.message}
        </Link>
        <span className="inline-flex items-center gap-1 rounded-full bg-lagoon-soft px-2.5 py-1 text-xs font-bold text-lagoon-ink">
          <Check size={12} strokeWidth={3} aria-hidden="true" /> {N.connected}
        </span>
        {!compact && (
          <form action={removeConnection.bind(null, state.id)}>
            <button className="min-h-11 px-2 text-xs font-semibold text-muted hover:text-danger">{N.remove}</button>
          </form>
        )}
      </div>
    );
  }

  if (state.kind === "sent") {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-sun-soft px-2.5 py-1 text-xs font-bold text-sun-ink">
          <Clock size={12} aria-hidden="true" /> {N.pending}
        </span>
        {state.cancellable && (
          <form action={removeConnection.bind(null, state.id)}>
            <button className="min-h-11 px-2 text-xs font-semibold text-muted hover:text-danger">{N.cancel}</button>
          </form>
        )}
      </div>
    );
  }

  if (state.kind === "incoming") {
    return (
      <div className="space-y-2">
        <p className="text-xs font-bold text-brand">{N.theyAsked}</p>
        {state.note && <p className="rounded-xl bg-surface-2 px-3 py-2 text-sm italic wrap-anywhere">“{state.note}”</p>}
        <div className="flex flex-wrap gap-2">
          <form action={respondToRequest.bind(null, state.id, true)}>
            <button className={compact ? btnSoft : btn}>
              <Check size={compact ? 13 : 16} aria-hidden="true" /> {N.accept}
            </button>
          </form>
          {!state.declinedBefore && (
            <form action={respondToRequest.bind(null, state.id, false)}>
              <button className={compact ? "inline-flex min-h-11 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold text-muted hover:text-danger" : btnGhost}>
                <X size={compact ? 13 : 16} aria-hidden="true" /> {N.decline}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <details className="group">
      <summary className={`${compact ? btnSoft : btn} cursor-pointer list-none`}>
        <UserPlus size={compact ? 13 : 16} aria-hidden="true" /> {N.connect}
      </summary>
      <ActionForm action={sendConnectionRequest} submitLabel={N.sendRequest} pendingLabel={t.common.sending} className="mt-3 space-y-3">
        <input type="hidden" name="addressee_id" value={otherId} />
        <textarea name="note" rows={2} maxLength={300} placeholder={N.notePh} aria-label={N.notePh} className={input} />
      </ActionForm>
    </details>
  );
}
