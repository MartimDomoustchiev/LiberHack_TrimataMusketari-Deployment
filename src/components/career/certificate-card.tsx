import { Award, ExternalLink } from "lucide-react";
import { claimCertificate } from "@/app/actions/career-certificates";
import { ActionForm } from "@/components/action-form";
import { IconTile, btnGhost, hint, input, label } from "@/components/ui";
import "@/styles/career.css";
import { CREDENTIAL_URL_MAX, safeIssuerHref } from "@/lib/certificates/url";
import type { RankedCertificate } from "@/lib/certificates/rank";
import type { CareerDict } from "@/lib/i18n/career";

/**
 * One suggested certificate. Everything shown comes from the curated catalog entry (the AI only chose which entries to
 * show). The link goes to the issuer's own page, and only when it passes the allowlist (https, the issuer's domain);
 * it opens in a new tab with rel="noopener noreferrer". An entry that no person has checked yet says so ("Details not
 * checked by our team yet"), and only a checked one says "Checked on <date>". "I have it" opens a small form for the credential link.
 */
export function CertificateCard({ item, c }: { item: RankedCertificate; c: CareerDict }) {
  const { entry, covers } = item;
  const C = c.certificates;
  const href = safeIssuerHref(entry.issuerUrl, entry.issuer);
  const fieldId = `credential-url-${entry.id}`;
  return (
    <li className="cr-cert cr-lift rounded-2xl border border-border bg-surface p-4 shadow-card sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="cr-medal shrink-0"><IconTile icon={Award} tone="sun" size="sm" /></span>
          <div className="min-w-0">
            <h3 className="font-heading text-lg font-bold leading-snug text-heading">{entry.name}</h3>
            <p className="mt-0.5 text-sm text-muted">
              {entry.issuer} · {C.level[entry.level] ?? entry.level}
            </p>
          </div>
        </div>
        {href && (
          <a href={href} target="_blank" rel="noopener noreferrer" aria-label={C.officialAria(entry.name)} className={btnGhost}>
            {C.official}
            <ExternalLink size={14} aria-hidden="true" />
          </a>
        )}
      </div>

      <dl className="mt-3 grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
        <div>
          <dt className="font-semibold text-heading">{C.priceLabel}</dt>
          <dd className="text-foreground">{entry.price || C.priceOnPage}</dd>
        </div>
        <div>
          <dt className="font-semibold text-heading">{C.languageLabel}</dt>
          <dd className="text-foreground">{C.languages[entry.language] ?? entry.language.toUpperCase()}</dd>
        </div>
      </dl>

      <p className="mt-3 text-sm text-muted">{C.skills(entry.skills.join(", "))}</p>
      {covers.length > 0 && <p className="mt-1 text-sm font-semibold text-heading">{C.covers(covers.join(", "))}</p>}
      {/* the catalog is checked by a person entry by entry (verifiedAt/verifiedBy); until then the card says so instead of implying it */}
      <p className="mt-1 text-xs text-muted">{entry.verifiedAt ? C.verifiedOn(entry.verifiedAt) : C.unverified}</p>

      <details className="mt-4">
        <summary className={`${btnGhost} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>{C.have}</summary>
        <div className="mt-3">
          <ActionForm action={claimCertificate} submitLabel={C.add} pendingLabel={C.adding}>
            <input type="hidden" name="certificate_id" value={entry.id} />
            <div>
              <label htmlFor={fieldId} className={label}>
                {C.credentialUrl}
              </label>
              <input
                id={fieldId}
                name="credential_url"
                type="url"
                required
                maxLength={CREDENTIAL_URL_MAX}
                inputMode="url"
                autoComplete="off"
                placeholder="https://"
                className={input}
              />
              <p className={hint}>{C.haveHint}</p>
            </div>
          </ActionForm>
        </div>
      </details>
    </li>
  );
}
