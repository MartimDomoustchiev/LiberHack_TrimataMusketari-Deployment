import Link from "next/link";
import { redirect } from "next/navigation";
import { ClipboardList, Crown, ExternalLink, Pencil, Plus, ShieldAlert, Users } from "lucide-react";
import { CompanyLogo, listingMeta } from "@/components/listing-ui";
import { ConfirmDelete } from "@/components/confirm-delete";
import { ClearNotice } from "@/components/clear-notice";
import { SubmitButton } from "@/components/action-form";
import { EmptyState, PageHeader, btn } from "@/components/ui";
import { deleteListing, setListingStatus } from "@/app/actions/listings";
import { requireOnboarded } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { formatDay } from "@/lib/dates";
import { isPremium, isVerified } from "@/lib/types";
import { LISTING_COLUMNS, isLive, isMissingTable, type Listing } from "@/lib/listings";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.jobs.listingsTitle };
}

type Row = Listing & { applications: { status: string }[] };

const small = "inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border px-3 text-sm font-semibold text-heading transition hover:border-heading/40";

export default async function ListingsPage({ searchParams }: PageProps<"/listings">) {
  const [sp, { t }, { supabase, user, profile }] = await Promise.all([searchParams, getT(), requireOnboarded()]);
  if (profile.role !== "employer") redirect("/applications?notice=employers");
  const J = t.jobs;
  const notice = typeof sp.notice === "string" ? sp.notice : "";
  const err = typeof sp.error === "string" ? sp.error : "";

  const { data, error } = await supabase
    .from("listings")
    .select(`${LISTING_COLUMNS}, applications(status)`)
    .eq("employer_id", user.id)
    .order("created_at", { ascending: false })
    .returns<Row[]>();
  const rows = data ?? [];
  const verified = isVerified(profile);
  const premium = isPremium(profile);
  const liveCount = rows.filter((r) => isLive(r)).length;
  const atLimit = !premium && liveCount >= 2;
  const notices: Record<string, string> = { published: J.publishedOk, saved: J.savedOk, closed: J.closedOk, reopened: J.reopenedOk, deleted: J.deletedOk };
  const errors: Record<string, string> = { limit: J.formErr.limit, save: J.formErr.generic, delete: J.formErr.generic };

  return (
    <div>
      {(notice || err) && <ClearNotice param={notice ? "notice" : "error"} />}
      <PageHeader
        icon={ClipboardList}
        tone="flame"
        title={J.listingsTitle}
        subtitle={J.listingsSub}
        action={
          verified && !atLimit ? (
            <Link href="/listings/new" className={btn}><Plus size={18} aria-hidden="true" /> {J.newListing}</Link>
          ) : undefined
        }
      />

      {notices[notice] && <p role="status" className="mb-5 rounded-2xl bg-success-soft px-4 py-3 font-semibold text-success">{notices[notice]}</p>}
      {errors[err] && <p role="alert" className="mb-5 rounded-2xl bg-danger-soft px-4 py-3 text-danger">{errors[err]}</p>}

      {!verified && (
        <p className="mb-5 flex items-start gap-3 rounded-2xl bg-sun-soft px-4 py-3 text-sun-ink">
          <ShieldAlert size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{J.needVerification} <Link href="/settings" className="font-bold underline">{t.common.settings}</Link></span>
        </p>
      )}
      {verified && !premium && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3">
          <p className="text-sm text-foreground">{atLimit ? J.formErr.limit : J.freeLimit(liveCount)}</p>
          <Link href="/pricing" className="inline-flex items-center gap-1.5 text-sm font-bold text-brand hover:underline">
            <Crown size={16} aria-hidden="true" /> {J.goPremium}
          </Link>
        </div>
      )}

      {isMissingTable(error) ? (
        <p className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center text-muted">{J.notReady}</p>
      ) : rows.length === 0 ? (
        <EmptyState icon={ClipboardList} tone="flame" title={J.listingsEmpty} body={J.listingsEmptyBody} href={verified ? "/listings/new" : undefined} cta={verified ? J.newListing : undefined} />
      ) : (
        <ul className="space-y-3">
          {rows.map((l) => {
            const live = isLive(l);
            const total = l.applications.filter((a) => a.status !== "withdrawn").length;
            const fresh = l.applications.filter((a) => a.status === "applied").length;
            const state = live ? J.open : l.status === "open" ? J.expired : J.closed;
            return (
              <li key={l.id} className="relative rounded-2xl border border-border bg-surface p-4 sm:p-5">
                <div className="flex items-start gap-3 sm:gap-4">
                  <CompanyLogo name={l.company} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <Link href={`/listings/${l.id}`} prefetch={false} className="font-heading text-lg font-bold text-heading hover:text-brand after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-brand">{l.title}</Link>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${live ? "bg-success-soft text-success" : "bg-surface-2 text-muted"}`}>{state}</span>
                    </div>
                    <p className="text-sm text-muted">
                      {J.kindOne[l.kind]} · {listingMeta(l, t, false)} · {formatDay(t.locale, l.created_at)}
                    </p>
                    <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                      <Link href={`/listings/${l.id}`} className="inline-flex items-center gap-1.5 font-bold text-heading hover:text-brand">
                        <Users size={16} aria-hidden="true" /> {J.applicantsCount(total)}
                      </Link>
                      {fresh > 0 && <span className="rounded-full bg-flame-soft px-2 py-0.5 text-xs font-bold text-flame-ink">{J.newCount(fresh)}</span>}
                    </p>
                  </div>
                </div>
                <div className="relative z-10 mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  <Link href={`/listings/${l.id}/edit`} className={small}><Pencil size={14} aria-hidden="true" /> {t.common.edit}</Link>
                  {live && <Link href={`/internships/${l.id}`} className={small}><ExternalLink size={14} aria-hidden="true" /> {J.viewOnBoard}</Link>}
                  <form action={setListingStatus.bind(null, l.id, live ? "closed" : "open")}>
                    <SubmitButton className={small}>{live ? J.close : J.reopen}</SubmitButton>
                  </form>
                  {l.applications.length === 0 && (
                    <span className="ml-auto">
                      <ConfirmDelete action={deleteListing.bind(null, l.id)} label={J.deleteListing} confirmLabel={J.deleteConfirm} />
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
