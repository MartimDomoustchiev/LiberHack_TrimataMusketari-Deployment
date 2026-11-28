import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2, ExternalLink, MessageCircle, Pencil, Plus } from "lucide-react";
import { CompanyLogo, listingAction, listingMeta } from "@/components/listing-ui";
import { ConfirmDelete } from "@/components/confirm-delete";
import { ClearNotice } from "@/components/clear-notice";
import { SubmitButton } from "@/components/action-form";
import { EmptyState, PageHeader, btn, textLink } from "@/components/ui";
import { deleteListing, setListingStatus } from "@/app/actions/listings";
import { requireOnboarded } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { formatDay } from "@/lib/dates";
import { hasCompany } from "@/lib/types";
import { LISTING_COLUMNS, isLive, isMissingTable, type Listing } from "@/lib/listings";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.nav.company };
}

/**
 * "My company": the person's company name and the listings it has posted. Anybody who added a company in Settings
 * has this tab; candidates write to them from the listing (Messages), there is no approval step.
 */
export default async function CompanyPage({ searchParams }: PageProps<"/company">) {
  const [sp, { t }, { supabase, user, profile }] = await Promise.all([searchParams, getT(), requireOnboarded()]);
  if (!hasCompany(profile)) redirect("/settings");
  const J = t.jobs;
  const notice = typeof sp.notice === "string" ? sp.notice : "";
  const err = typeof sp.error === "string" ? sp.error : "";

  const { data, error } = await supabase
    .from("listings")
    .select(LISTING_COLUMNS)
    .eq("employer_id", user.id)
    .order("created_at", { ascending: false })
    .returns<Listing[]>();
  const rows = data ?? [];

  // how many people wrote about each listing (messages.listing_id exists after migration 71; without it: no counts)
  const conversations = new Map<string, Set<string>>();
  if (rows.length > 0) {
    const { data: msgs } = await supabase
      .from("messages")
      .select("listing_id, sender_id")
      .eq("recipient_id", user.id)
      .in("listing_id", rows.map((l) => l.id))
      .returns<{ listing_id: string | null; sender_id: string }[]>();
    for (const m of msgs ?? []) {
      if (!m.listing_id) continue;
      conversations.set(m.listing_id, (conversations.get(m.listing_id) ?? new Set()).add(m.sender_id));
    }
  }

  const notices: Record<string, string> = { published: J.publishedOk, saved: J.savedOk, closed: J.closedOk, reopened: J.reopenedOk, deleted: J.deletedOk };
  const errors: Record<string, string> = { limit: J.formErr.limit, save: J.formErr.generic, delete: J.formErr.generic };

  return (
    <div>
      {(notice || err) && <ClearNotice param={notice ? "notice" : "error"} />}
      <PageHeader
        icon={Building2}
        tone="flame"
        title={profile.company_name}
        subtitle={J.companySub}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/listings/new" className={btn}><Plus size={18} aria-hidden="true" /> {J.newListing}</Link>
            <Link href="/settings#company-title" className={listingAction}><Pencil size={14} aria-hidden="true" /> {J.companyEdit}</Link>
          </div>
        }
      />

      {notices[notice] && <p role="status" className="mb-5 rounded-2xl bg-success-soft px-4 py-3 font-semibold text-success">{notices[notice]}</p>}
      {errors[err] && <p role="alert" className="mb-5 rounded-2xl bg-danger-soft px-4 py-3 text-danger">{errors[err]}</p>}

      {isMissingTable(error) ? (
        <p className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center text-muted">{J.notReady}</p>
      ) : rows.length === 0 ? (
        <EmptyState icon={Building2} tone="flame" title={J.listingsEmpty} body={J.listingsEmptyBody} href="/listings/new" cta={J.newListing} />
      ) : (
        <ul className="space-y-3">
          {rows.map((l) => {
            const live = isLive(l);
            const talking = conversations.get(l.id)?.size ?? 0;
            const state = live ? J.open : l.status === "open" ? J.expired : J.closed;
            return (
              <li key={l.id} className="relative rounded-2xl border border-border bg-surface p-4 sm:p-5">
                <div className="flex items-start gap-3 sm:gap-4">
                  <CompanyLogo name={l.company} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <Link href={`/internships/${l.id}`} prefetch={false} className="font-heading text-lg font-bold text-heading hover:text-brand">{l.title}</Link>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${live ? "bg-success-soft text-success" : "bg-surface-2 text-muted"}`}>{state}</span>
                    </div>
                    <p className="text-sm text-muted">
                      {J.kindOne[l.kind]} · {listingMeta(l, t, false)} · {formatDay(t.locale, l.created_at)}
                    </p>
                    <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                      <Link href="/messages" className={`${textLink} gap-1.5 font-bold text-heading hover:text-brand`}>
                        <MessageCircle size={16} aria-hidden="true" /> {J.companyConversations(talking)}
                      </Link>
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  <Link href={`/listings/${l.id}/edit`} className={listingAction}><Pencil size={14} aria-hidden="true" /> {t.common.edit}</Link>
                  {live && <Link href={`/internships/${l.id}`} className={listingAction}><ExternalLink size={14} aria-hidden="true" /> {J.viewOnBoard}</Link>}
                  <form action={setListingStatus.bind(null, l.id, live ? "closed" : "open")}>
                    <SubmitButton className={listingAction}>{live ? J.close : J.reopen}</SubmitButton>
                  </form>
                  <span className="ml-auto">
                    <ConfirmDelete action={deleteListing.bind(null, l.id)} label={J.deleteListing} confirmLabel={J.deleteConfirm} />
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
