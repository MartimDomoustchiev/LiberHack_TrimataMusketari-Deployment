"use client";

import { linkLinkedin, requestLinkedinConfirmation, unlinkLinkedin } from "@/app/actions/linkedin";
import { ActionForm } from "@/components/action-form";
import { hint, input, label } from "@/components/ui";
import type { linkedinEn } from "@/lib/i18n/linkedin";
import "@/styles/auth.css";

export type LinkedinState = { username: string | null; verified: boolean };
type Texts = typeof linkedinEn;

function LinkForm({ L }: { L: Texts }) {
  return (
    <ActionForm action={linkLinkedin} submitLabel={L.checkProfile} pendingLabel={L.checking} className="space-y-3">
      <div>
        <label htmlFor="linkedin-url" className={label}>{L.urlLabel}</label>
        <input id="linkedin-url" name="url" type="url" required maxLength={300} placeholder={L.urlPlaceholder} autoComplete="off" className={input} />
      </div>
    </ActionForm>
  );
}

/**
 * The LinkedIn block under the name on the owner's profile: the link, then the email the person uses with LinkedIn,
 * then the confirmation sent to that email (website: src/app/actions/linkedin.ts). Texts come in as plain strings.
 */
export function LinkedinLink({ state, L }: { state: LinkedinState; L: Texts }) {
  return (
    <section aria-labelledby="linkedin-title" className="stagger space-y-4 rounded-2xl border border-border bg-surface-2 p-4">
      <div>
        <h2 id="linkedin-title" className="font-heading text-lg font-bold text-heading">{L.title}</h2>
        <p className="mt-0.5 text-sm text-muted">{L.sub}</p>
      </div>

      {state.verified && state.username ? (
        <div className="space-y-3">
          <p className="font-semibold text-success">
            <span className="tick-pop inline-block">✓</span> {L.connected}:{" "}
            <a href={`https://www.linkedin.com/in/${state.username}`} target="_blank" rel="noopener noreferrer" className="underline">
              linkedin.com/in/{state.username}
            </a>
          </p>
          <ActionForm action={unlinkLinkedin} submitLabel={L.unlink} pendingLabel={L.checking} className="space-y-3">
            {null}
          </ActionForm>
        </div>
      ) : state.username ? (
        <div className="space-y-4">
          <p className="text-sm font-semibold text-heading">
            {L.pendingLine}: linkedin.com/in/{state.username}
          </p>
          <ActionForm action={requestLinkedinConfirmation} submitLabel={L.sendLink} pendingLabel={L.sending} className="space-y-3">
            <div>
              <label htmlFor="linkedin-email" className={label}>{L.emailLabel}</label>
              <input id="linkedin-email" name="email" type="email" required maxLength={254} autoComplete="email" className={input} />
              <p className={hint}>{L.emailHint}</p>
            </div>
          </ActionForm>
          <details className="text-sm">
            <summary className="cursor-pointer font-bold text-brand">{L.changeLink}</summary>
            <div className="mt-3">
              <LinkForm L={L} />
            </div>
          </details>
        </div>
      ) : (
        <LinkForm L={L} />
      )}
    </section>
  );
}
