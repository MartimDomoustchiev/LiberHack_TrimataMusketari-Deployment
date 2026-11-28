import Link from "next/link";
import { redirect } from "next/navigation";
import { Bookmark, Check, ClipboardList, MessageCircle } from "lucide-react";
import { CompanyLogo, StatusBadge, listingAction, listingMeta } from "@/components/listing-ui";
import { ConfirmDelete } from "@/components/confirm-delete";
import { ClearNotice } from "@/components/clear-notice";
import { JobMessageLink } from "@/components/job-message-link";
import { EmptyState, PageHeader } from "@/components/ui";
import { toggleSaved, withdrawApplication } from "@/app/actions/listings";
import { SubmitButton } from "@/components/action-form";
import { requireOnboarded } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { formatDay } from "@/lib/dates";
import { isLive, isMissingTable, type ApplicationStatus, type Listing } from "@/lib/listings";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.jobs.trackerTitle };
}

type Row = {
  id: string;
  status: ApplicationStatus;
  created_at: string;
  listing: Pick<Listing, "id" | "employer_id" | "title" | "company" | "city" | "workplace" | "paid" | "pay_text" | "status" | "closes_at"> | null;
};
type SavedRow = { created_at: string; listing: Row["listing"] };

const LISTING_EMBED = "listing:listings(id, employer_id, title, company, city, workplace, paid, pay_text, status, closes_at)";
const PIPELINE: ApplicationStatus[] = ["applied", "viewed", "interview", "offer"];

function Pipeline({ status, labels }: { status: ApplicationStatus; labels: Record<string, string> }) {
  if (status === "rejected" || status === "withdrawn") return null;
  const at = PIPELINE.indexOf(status);
  return (
    <ol className="mt-3 grid grid-cols-2 gap-x-1.5 gap-y-2 sm:grid-cols-4" aria-label={labels[status]}>
      {PIPELINE.map((s, i) => (
        <li key={s} className="min-w-0">
          <span className={`block h-1.5 rounded-full ${i <= at ? (status === "offer" ? "bg-success" : "bg-accent") : "bg-border"}`} aria-hidden="true" />
          <span className={`mt-1 block text-xs wrap-anywhere ${i <= at ? "font-semibold text-heading" : "text-muted"}`}>{labels[s]}</span>
        </li>
      ))}
    </ol>
  );
}

export default async function ApplicationsPage({ searchParams }: PageProps<"/applications">) {
  const [sp, { t }, { supabase, user, profile }] = await Promise.all([searchParams, getT(), requireOnboarded()]);
  if (profile.role === "employer") redirect("/listings");
  const J = t.jobs;
  const tab = sp.tab === "saved" ? "saved" : "applied";
  const notice = typeof sp.notice === "string" ? sp.notice : "";

  const [apps, saved] = await Promise.all([
    supabase.from("applications").select(`id, status, created_at, ${LISTING_EMBED}`).eq("applicant_id", user.id).order("created_at", { ascending: false }).returns<Row[]>(),
    supabase.from("saved_listings").select(`created_at, ${LISTING_EMBED}`).eq("user_id", user.id).order("created_at", { ascending: false }).returns<SavedRow[]>(),
  ]);
  const notReady = isMissingTable(apps.error);
  const applied = (apps.data ?? []).filter((a) => a.listing);
  const savedRows = (saved.data ?? []).filter((s) => s.listing);

  const tabClass = (on: boolean) =>
    `inline-flex min-h-11 items-center gap-2 border-b-2 px-1 font-bold transition ${on ? "border-accent text-heading" : "border-transparent text-muted hover:text-heading"}`;

  return (
    <div className="mx-auto max-w-4xl">
      {notice && <ClearNotice />}
      <PageHeader icon={ClipboardList} tone="flame" title={J.trackerTitle} subtitle={J.trackerSub} />
      {notice === "sent" && (
        <div role="status" className="mb-6 flex flex-col items-center rounded-2xl bg-success-soft px-6 py-8 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-success text-surface animate-check-pop">
            <Check size={30} strokeWidth={3} aria-hidden="true" />
          </span>
          <p className="mt-4 font-heading text-2xl font-bold text-heading">{J.sentTitle}</p>
          <p className="mt-1 max-w-md text-success">{J.sentNotice}</p>
          <Link href="/internships" className="mt-5 inline-flex min-h-11 items-center rounded-full bg-brand px-6 font-bold text-brand-fg hover:brightness-110">
            {J.sentMore}
          </Link>
        </div>
      )}
      {notice === "employers" && <p role="status" className="mb-5 rounded-2xl bg-surface-2 px-4 py-3 text-heading">{J.employersOnlyNotice}</p>}
      {notice === "withdrawn" && <p role="status" className="mb-5 rounded-2xl bg-surface-2 px-4 py-3 text-heading">{J.withdrawnOk}</p>}

      <nav className="mb-6 flex gap-6 border-b border-border" aria-label={J.trackerTitle}>
        <Link href="/applications" aria-current={tab === "applied" ? "page" : undefined} className={tabClass(tab === "applied")}>
          {J.tabApplied} <span className="rounded-full bg-surface-2 px-2 text-xs">{applied.length}</span>
        </Link>
        <Link href="/applications?tab=saved" aria-current={tab === "saved" ? "page" : undefined} className={tabClass(tab === "saved")}>
          {J.tabSaved} <span className="rounded-full bg-surface-2 px-2 text-xs">{savedRows.length}</span>
        </Link>
        {/* messages are only about jobs, so they live here, next to the applications */}
        <JobMessageLink supabase={supabase} userId={user.id} className={tabClass(false)} label={t.messages.title} unreadLabel={t.notifications.messages} />
      </nav>

      {notReady ? (
        <p className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center text-muted">{J.notReady}</p>
      ) : tab === "applied" ? (
        applied.length === 0 ? (
          <EmptyState icon={ClipboardList} tone="flame" title={J.trackerEmpty} body={J.trackerEmptyBody} href="/internships" cta={J.browse} />
        ) : (
          <ul className="space-y-3">
            {applied.map((a) => {
              const l = a.listing!;
              const canWithdraw = a.status === "applied" || a.status === "viewed" || a.status === "interview";
              return (
                <li key={a.id} className="relative rounded-2xl border border-border bg-surface p-4 sm:p-5">
                  <div className="flex items-start gap-3 sm:gap-4">
                    <CompanyLogo name={l.company} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <Link href={`/internships/${l.id}`} prefetch={false} className="font-heading text-lg font-bold text-heading hover:text-brand after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-brand">{l.title}</Link>
                        <StatusBadge status={a.status} t={t} />
                        {!isLive(l) && <span className="text-xs font-semibold text-muted">{J.listingClosed}</span>}
                      </div>
                      <p className="text-sm text-muted">{listingMeta(l, t)}</p>
                      <p className="mt-1 text-sm text-foreground">{J.statusHelp[a.status]}</p>
                    </div>
                    {canWithdraw && (
                      <span className="relative z-10">
                        <ConfirmDelete action={withdrawApplication.bind(null, a.id)} label={J.withdraw} confirmLabel={J.withdrawConfirm} text={J.withdraw} />
                      </span>
                    )}
                  </div>
                  <div className="sm:ml-15">
                    <Pipeline status={a.status} labels={J.status} />
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-muted">{J.appliedOn(formatDay(t.locale, a.created_at))}</p>
                      {a.status !== "withdrawn" && (
                        <Link href={`/messages/${l.employer_id}?listing=${l.id}`} className={`${listingAction} relative z-10`}>
                          <MessageCircle size={14} aria-hidden="true" /> {t.messages.writeEmployer}
                        </Link>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )
      ) : savedRows.length === 0 ? (
        <EmptyState icon={Bookmark} tone="lagoon" title={J.savedEmpty} body={J.savedEmptyBody} href="/internships" cta={J.browse} />
      ) : (
        <ul className="space-y-3">
          {savedRows.map((s) => {
            const l = s.listing!;
            const appliedHere = applied.some((a) => a.listing?.id === l.id);
            return (
              <li key={l.id} className="relative flex items-center gap-3 rounded-2xl border border-border bg-surface p-4 sm:gap-4 sm:p-5">
                <CompanyLogo name={l.company} />
                <div className="min-w-0 flex-1">
                  <Link href={`/internships/${l.id}`} prefetch={false} className="font-heading text-lg font-bold text-heading hover:text-brand after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-brand">{l.title}</Link>
                  <p className="text-sm text-muted">{listingMeta(l, t)}</p>
                </div>
                {appliedHere ? (
                  <span className="text-sm font-bold text-success">{J.applied}</span>
                ) : isLive(l) ? (
                  <Link href={`/internships/${l.id}/apply`} className="relative z-10 hidden min-h-11 items-center rounded-full bg-brand px-4 text-sm font-bold text-brand-fg hover:brightness-110 sm:inline-flex">{J.apply}</Link>
                ) : (
                  <span className="text-sm text-muted">{J.listingClosed}</span>
                )}
                <form action={toggleSaved.bind(null, l.id, false)} className="relative z-10">
                  <SubmitButton className="inline-flex size-11 items-center justify-center rounded-full text-flame-ink hover:bg-surface-2">
                    <Bookmark size={18} fill="currentColor" aria-hidden="true" />
                    <span className="sr-only">{t.common.delete}: {l.title}</span>
                  </SubmitButton>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
