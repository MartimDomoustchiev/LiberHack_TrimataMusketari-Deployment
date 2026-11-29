import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, MessageCircle, Pencil, Plus, Settings } from "lucide-react";
import { ClearNotice } from "@/components/clear-notice";
import { SubmitButton } from "@/components/action-form";
import { CompanyLogo, listingAction, listingMeta } from "@/components/listing-ui";
import { ConfirmDelete } from "@/components/confirm-delete";
import { EmptyState, PageHeader, btn, textLink } from "@/components/ui";
import { InviteScene } from "@/components/invite-scene";
import { deleteListing, setListingStatus } from "@/app/actions/listings";
import { getCompany } from "@/lib/companies";
import { formatDay } from "@/lib/dates";
import { LISTING_COLUMNS, isLive, type Listing } from "@/lib/listings";
import { requireOnboarded } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import "@/styles/jobs.css";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.companies.title, robots: { index: false, follow: false } };
}

/** One company: its listings (and their conversation counts), with new listing, messages and settings. */
export default async function CompanyPage({ params, searchParams }: PageProps<"/companies/[id]">) {
  const [{ id }, sp, { t }, { supabase }] = await Promise.all([params, searchParams, getT(), requireOnboarded()]);
  if (!UUID.test(id)) notFound();
  const company = await getCompany(supabase, id);
  if (!company) notFound();
  const C = t.companies;
  const J = t.jobs;
  const notice = typeof sp.notice === "string" ? sp.notice : "";
  const err = typeof sp.error === "string" ? sp.error : "";

  const { data: listingsData, error } = await supabase.from("listings").select(LISTING_COLUMNS)
    .eq("company_id", id).order("created_at", { ascending: false }).returns<Listing[]>();
  const rows = listingsData ?? [];
  const { data: msgs } = await supabase.from("messages").select("listing_id, sender_id")
    .eq("company_id", id).returns<{ listing_id: string | null; sender_id: string }[]>();
  const talking = new Map<string, Set<string>>();
  const people = new Set<string>();
  for (const m of msgs ?? []) {
    if (m.listing_id) talking.set(m.listing_id, (talking.get(m.listing_id) ?? new Set()).add(m.sender_id));
    people.add(m.sender_id);
  }
  const messageCount = people.size;
  const notices: Record<string, string> = { published: J.publishedOk, saved: J.savedOk, closed: J.closedOk, reopened: J.reopenedOk, deleted: J.deletedOk, created: C.created };
  const errors: Record<string, string> = { limit: J.formErr.limit, save: J.formErr.generic, delete: J.formErr.generic };

  return (
    <div className="relative isolate space-y-6">
      {/* soft shapes drifting behind the page (decorative) */}
      <div className="jb-ambient" aria-hidden="true"><i /><i /><i /></div>
      {(notice || err) && <ClearNotice param={notice ? "notice" : "error"} />}
      <Link href="/companies" className={`${textLink} gap-1.5 text-sm font-semibold text-muted hover:text-heading`}>
        <ArrowLeft size={16} aria-hidden="true" /> {C.back}
      </Link>
      <PageHeader icon={Settings} tone="flame" title={company.name} subtitle={company.about || C.sub}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/companies/${id}/listings/new`} className={btn}><Plus size={18} aria-hidden="true" /> {C.newListing}</Link>
            <Link href={`/companies/${id}/messages`} className={listingAction}><MessageCircle size={14} aria-hidden="true" /> {C.messages} ({messageCount})</Link>
            <Link href={`/companies/${id}/settings`} className={listingAction}><Pencil size={14} aria-hidden="true" /> {C.settings}</Link>
          </div>
        } />
      {company.website && (
        <a href={company.website} target="_blank" rel="noopener noreferrer" className={`${textLink} inline-flex items-center gap-1.5 text-sm font-bold text-brand`}>
          <ExternalLink size={14} aria-hidden="true" /> {company.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
        </a>
      )}
      {notices[notice] && <p role="status" className="scale-in rounded-2xl bg-success-soft px-4 py-3 font-semibold text-success">{notices[notice]}</p>}
      {errors[err] && <p role="alert" className="shake rounded-2xl bg-danger-soft px-4 py-3 text-danger">{errors[err]}</p>}

      {error ? (
        <p className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center text-muted">{J.notReady}</p>
      ) : rows.length === 0 ? (
        <InviteScene><EmptyState icon={Settings} tone="flame" title={C.noListings} body="" /></InviteScene>
      ) : (
        <ul className="stagger space-y-3">
          {rows.map((l) => {
            const live = isLive(l);
            const state = live ? J.open : l.status === "open" ? J.expired : J.closed;
            const people = talking.get(l.id)?.size ?? 0;
            return (
              <li key={l.id} className="jb-row relative rounded-2xl border border-border bg-surface p-4 sm:p-5">
                <div className="flex items-start gap-3 sm:gap-4">
                  <CompanyLogo name={company.name} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <Link href={`/internships/${l.id}`} prefetch={false} className="font-heading text-lg font-bold text-heading hover:text-brand">{l.title}</Link>
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${live ? "bg-success-soft text-success" : "bg-surface-2 text-muted"}`}>
                        {live && <span className="jb-dot jb-pop" aria-hidden="true" style={{ width: "0.4rem", height: "0.4rem", "--dot": "var(--success)" } as React.CSSProperties} />}
                        {state}
                      </span>
                    </div>
                    <p className="text-sm text-muted">{J.kindOne[l.kind]} · {listingMeta(l, t, false)} · {formatDay(t.locale, l.created_at)}</p>
                    <p className="mt-2 text-sm">
                      <Link href={`/companies/${id}/messages?listing=${l.id}`} className={`${textLink} font-bold text-heading hover:text-brand`}>
                        {C.talking(people)}
                      </Link>
                    </p>
                  </div>
                </div>
                <div className="relative z-10 mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  <Link href={`/companies/${id}/listings/${l.id}/edit`} className={listingAction}><Pencil size={14} aria-hidden="true" /> {t.common.edit}</Link>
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
