import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Check, FileText, UserRound } from "lucide-react";
import { ApplyForm } from "@/components/apply-form";
import { CompanyLogo, listingMeta } from "@/components/listing-ui";
import { Card, textLink } from "@/components/ui";
import { requireOnboarded } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { LISTING_COLUMNS, isLive, type Listing } from "@/lib/listings";
import { MAX_LETTER } from "@/lib/ai/cover";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.jobs.applyTitle };
}

export default async function ApplyPage({ params }: PageProps<"/internships/[id]/apply">) {
  const [{ id }, { t }, { supabase, user, profile }] = await Promise.all([params, getT(), requireOnboarded()]);
  const J = t.jobs;
  if (!UUID.test(id)) notFound();
  const { data: l } = await supabase.from("listings").select(LISTING_COLUMNS).eq("id", id).maybeSingle<Listing>();
  if (!l) notFound();
  if (profile.role === "employer") redirect(`/internships/${id}`);

  const [{ data: existing }, { data: cv }] = await Promise.all([
    supabase.from("applications").select("id").eq("listing_id", id).eq("applicant_id", user.id).maybeSingle(),
    supabase.from("cvs").select("summary, bullets, skills").eq("user_id", user.id).maybeSingle(),
  ]);
  if (existing) redirect("/applications");
  if (!isLive(l)) redirect(`/internships/${id}`);
  const bullets = ((cv?.bullets as { text: string }[] | null) ?? []).length;

  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/internships/${id}`} className={`${textLink} gap-1.5 text-sm font-semibold text-muted hover:text-heading`}>
        <ArrowLeft size={16} className="shrink-0" aria-hidden="true" /> {l.title}
      </Link>
      <div className="mt-4 flex items-start gap-4">
        <CompanyLogo name={l.company} size={56} />
        <div className="min-w-0">
          <h1 className="text-3xl font-bold sm:text-4xl">{J.applyTitle}</h1>
          <p className="mt-1 text-lg text-foreground">{J.applyTo(l.title, l.company)}</p>
          <p className="text-sm text-muted">{listingMeta(l, t, false)}</p>
        </div>
      </div>
      <p className="mt-5 text-foreground">{J.applySub}</p>

      <Card className="mt-6">
        <p className="eyebrow text-heading">{J.whatTheySee}</p>
        <ul className="mt-4 space-y-3">
          <li className="flex flex-wrap items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-success-soft text-success"><Check size={18} strokeWidth={3} aria-hidden="true" /></span>
            <span className="min-w-0 flex-[1_1_7rem]">
              <span className="block font-semibold text-heading">{J.yourProfile}</span>
              <span className="block text-sm wrap-anywhere text-muted">{profile.full_name}{profile.headline ? ` · ${profile.headline}` : ""}</span>
            </span>
            <Link href={`/profile/${user.id}`} className={`${textLink} gap-1.5 text-sm font-bold text-brand hover:underline`}><UserRound size={16} className="shrink-0" aria-hidden="true" /> {t.common.viewProfile}</Link>
          </li>
          <li className="flex flex-wrap items-center gap-3">
            {cv ? (
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-success-soft text-success"><Check size={18} strokeWidth={3} aria-hidden="true" /></span>
            ) : (
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sun-soft text-sun-ink"><FileText size={17} aria-hidden="true" /></span>
            )}
            <span className="min-w-0 flex-[1_1_7rem]">
              <span className="block font-semibold text-heading">{J.yourCv}</span>
              <span className="block text-sm text-muted">{cv ? `${String(cv.summary).slice(0, 90)}${bullets ? ` · ${bullets} ✓` : ""}` : J.noCv}</span>
            </span>
            <Link href="/cv" className={`${textLink} text-sm font-bold text-brand hover:underline`}>{cv ? t.common.edit : J.makeCv}</Link>
          </li>
        </ul>
      </Card>

      <Card className="mt-5">
        <ApplyForm
          listingId={l.id}
          labels={{
            coverLetter: J.coverLetter,
            coverPh: J.coverPh,
            coverHint: J.coverHint,
            aiDraft: J.aiDraft,
            aiDrafting: J.aiDrafting,
            aiDrafted: J.aiDrafted,
            aiReplaceHint: J.aiReplaceHint,
            send: J.send,
            sending: J.sending,
            tooLong: J.coverTooLong,
          }}
          max={MAX_LETTER}
        />
      </Card>
    </div>
  );
}
