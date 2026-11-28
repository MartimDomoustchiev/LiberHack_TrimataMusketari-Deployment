import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ExternalLink, MessageCircle, Pencil, UserRound, Users } from "lucide-react";
import { StatusBadge, listingAction } from "@/components/listing-ui";
import { MarkViewed } from "@/components/listing-client";
import { SubmitButton } from "@/components/action-form";
import { ClearNotice } from "@/components/clear-notice";
import { JobMessageLink } from "@/components/job-message-link";
import { Avatar, EmptyState, Tag, input, textLink } from "@/components/ui";
import { setApplicationStatus } from "@/app/actions/listings";
import { requireOnboarded } from "@/lib/session";
import { shownAvatar, shownName } from "@/lib/anonymous";

import { getT } from "@/lib/i18n/server";
import { formatDay } from "@/lib/dates";
import { EMPLOYER_STATUSES, LISTING_COLUMNS, isLive, type Application, type Listing } from "@/lib/listings";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.jobs.applicantsTitle };
}

type Row = Application & {
  applicant: { id: string; full_name: string; headline: string; city: string; skills: string[]; avatar_path?: string | null; is_anonymous?: boolean } | null;
};


export default async function ApplicantsPage({ params, searchParams }: PageProps<"/listings/[id]">) {
  const [{ id }, sp, { t }, { supabase, user, profile }] = await Promise.all([params, searchParams, getT(), requireOnboarded()]);
  if (profile.role !== "employer") redirect("/applications");
  if (!UUID.test(id)) notFound();
  const J = t.jobs;
  const { data: l } = await supabase.from("listings").select(LISTING_COLUMNS).eq("id", id).eq("employer_id", user.id).maybeSingle<Listing>();
  if (!l) notFound();

  const { data } = await supabase
    .from("applications")
    .select("id, listing_id, applicant_id, cover_letter, cv, status, created_at, updated_at, applicant:profiles!applications_applicant_id_fkey(id, full_name, headline, city, skills, avatar_path, is_anonymous)")
    .eq("listing_id", id)
    .order("created_at", { ascending: false })
    .returns<Row[]>();
  const rows = (data ?? []).filter((r) => r.status !== "withdrawn");
  const notice = typeof sp.notice === "string" ? sp.notice : "";

  return (
    <div className="mx-auto max-w-4xl">
      {notice && <ClearNotice />}
      <MarkViewed listingId={l.id} pending={rows.some((r) => r.status === "applied")} />
      <Link href="/listings" className={`${textLink} gap-1.5 text-sm font-semibold text-muted hover:text-heading`}>
        <ArrowLeft size={16} aria-hidden="true" /> {J.backToListings}
      </Link>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow text-muted">{J.applicantsTitle} · {J.applicantsCount(rows.length)}</p>
          <h1 className="mt-1 text-3xl font-bold sm:text-4xl">{l.title}</h1>
          <p className="mt-1 text-muted">{isLive(l) ? J.open : J.closed} · {formatDay(t.locale, l.created_at)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <JobMessageLink supabase={supabase} userId={user.id} className={listingAction} label={t.messages.title} unreadLabel={t.notifications.messages} />
          <Link href={`/listings/${l.id}/edit`} className={listingAction}><Pencil size={14} aria-hidden="true" /> {J.editListing}</Link>
          {isLive(l) && <Link href={`/internships/${l.id}`} className={listingAction}><ExternalLink size={14} aria-hidden="true" /> {J.viewOnBoard}</Link>}
        </div>
      </div>
      {notice === "status" && <p role="status" className="mt-5 rounded-2xl bg-success-soft px-4 py-3 font-semibold text-success">{J.statusSaved}</p>}
      {notice === "status-error" && <p role="alert" className="mt-5 rounded-2xl bg-danger-soft px-4 py-3 text-danger">{J.formErr.generic}</p>}

      <div className="mt-6">
        {rows.length === 0 ? (
          <EmptyState icon={Users} tone="lagoon" title={J.noApplicants} body={J.noApplicantsBody} href="/discover" cta={t.nav.findTalent} />
        ) : (
          <ul className="space-y-4">
            {rows.map((a) => {
              const p = a.applicant;
              const name = p ? shownName(p, user.id, t.common.anonymousProfile) : "—";
              const cv = a.cv ?? {};
              return (
                <li key={a.id} id={`app-${a.id}`} className="scroll-mt-24 rounded-2xl border border-border bg-surface p-4 sm:p-6">
                  <div className="flex flex-wrap items-start gap-3 sm:gap-4">
                    <Avatar name={name} size={48} src={p ? shownAvatar(p, user.id) : null} />
                    <div className="min-w-0 flex-[1_1_12rem]">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <p className="font-heading text-lg font-bold text-heading">{name}</p>
                        <StatusBadge status={a.status} t={t} />
                      </div>
                      <p className="text-sm text-muted">{[p?.headline, p?.city].filter(Boolean).join(" · ")}</p>
                      <p className="mt-0.5 text-xs text-muted">{J.appliedOn(formatDay(t.locale, a.created_at))}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {p && <Link href={`/profile/${p.id}`} className={listingAction}><UserRound size={14} aria-hidden="true" /> {J.openProfile}</Link>}
                      {p && <Link href={`/messages/${p.id}?listing=${l.id}`} className={listingAction}><MessageCircle size={14} aria-hidden="true" /> {J.message}</Link>}
                    </div>
                  </div>

                  {(p?.skills?.length ?? 0) > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {p!.skills.slice(0, 10).map((s) => <Tag key={s}>{s}</Tag>)}
                    </div>
                  )}

                  <details className="group mt-4 rounded-xl bg-surface-2 p-4" open={rows.length <= 3}>
                    <summary className="min-h-11 cursor-pointer py-2.5 font-semibold text-heading">{J.coverLetterLabel}</summary>
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-foreground">{a.cover_letter || J.noLetter}</p>
                  </details>
                  <details className="mt-2 rounded-xl bg-surface-2 p-4">
                    <summary className="min-h-11 cursor-pointer py-2.5 font-semibold text-heading">{J.cvLabel}</summary>
                    {cv.summary || cv.bullets?.length ? (
                      <div className="mt-2 text-sm text-foreground">
                        {cv.summary && <p className="leading-relaxed">{cv.summary}</p>}
                        {cv.bullets && cv.bullets.length > 0 && (
                          <ul className="mt-2 list-disc space-y-1 pl-5">
                            {cv.bullets.map((b, i) => <li key={i}>{b.text}</li>)}
                          </ul>
                        )}
                        {cv.skills && cv.skills.length > 0 && <p className="mt-2 text-muted">{cv.skills.join(" · ")}</p>}
                      </div>
                    ) : (
                      <p className="mt-2 text-sm text-muted">{J.noCvSnapshot}</p>
                    )}
                  </details>

                  <form action={setApplicationStatus} className="mt-4 flex flex-wrap items-center gap-2">
                    <input type="hidden" name="application_id" value={a.id} />
                    <input type="hidden" name="listing_id" value={l.id} />
                    <label htmlFor={`st-${a.id}`} className="text-sm font-semibold text-heading">{J.setStatus}</label>
                    <select id={`st-${a.id}`} name="status" defaultValue={a.status === "applied" ? "viewed" : a.status} className={`${input} w-auto py-2`}>
                      {EMPLOYER_STATUSES.map((s) => <option key={s} value={s}>{J.status[s]}</option>)}
                    </select>
                    <SubmitButton className="inline-flex min-h-11 items-center rounded-full bg-heading px-4 text-sm font-bold text-surface hover:brightness-110 disabled:opacity-60">
                      {t.common.save}
                    </SubmitButton>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
