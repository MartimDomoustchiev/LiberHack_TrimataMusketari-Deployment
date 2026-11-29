import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { educateForJob } from "@/app/actions/career-jobs";
import { CompatBar } from "@/components/career/compat-bar";
import { EducateButton } from "@/components/career/job-educate-button";
import { WhatToLearnPanel } from "@/components/what-to-learn";
import { JobSaveForm } from "@/components/job-save";
import { JobViewTracker } from "@/components/job-view-tracker";
import type { WhatToLearnReport } from "@/lib/learn/what-to-learn";
import { Card, Tag } from "@/components/ui";
import type { Compat } from "@/lib/contracts";
import { formatDay } from "@/lib/dates";
import type { CareerDict } from "@/lib/i18n/career";
import { fill, formatSalaryText, validDate } from "@/lib/jobs/format";
import { safeHttpsUrl } from "@/lib/jobs/urls";
import type { JobDetail } from "@/lib/jobs/job-page";
import "@/styles/career.css";

/**
 * The body of the two job pages (server components). Scraped text is rendered as plain text only (React escapes it),
 * and the description sits behind a "details" element: it is shown to the signed-in user who asked for the ad, never
 * on a public page (the pages are `noindex` and need a sign-in).
 */

function Shell({ c, children }: { c: CareerDict; children: ReactNode }) {
  return (
    <div className="stagger mx-auto max-w-3xl space-y-5">
      <Link href="/jobs" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-muted hover:text-heading">
        <ArrowLeft size={16} aria-hidden="true" />
        {c.jobs.detailBack}
      </Link>
      {children}
    </div>
  );
}

/** Two soft colour pools that drift slowly behind the title of a job (decorative). */
function HeroScene() {
  return (
    <div aria-hidden="true" className="cr-ambient" data-v="card">
      <i />
      <i />
    </div>
  );
}

function CompatSection({ compat, c }: { compat: Compat | null; c: CareerDict }) {
  if (!compat) return <p className="rounded-2xl bg-surface-2 px-4 py-3 text-sm text-heading">{c.jobs.detailNoBar}</p>;
  return (
    <section aria-label={c.compat.bar.title}>
      <Card>
        <CompatBar compat={compat} labels={c.compat.bar} maxGaps={8} />
      </Card>
    </section>
  );
}

/** An ad read from another site: its facts, the match, the original link, and the "Educate me" button. */
export function ExternalJobDetail({ job, compat, profileId, c, locale, saved }: {
  job: JobDetail; compat: Compat | null; profileId: string | null; c: CareerDict; locale: string;
  /** The person's own state for this job: starred, and its saved report. */
  saved?: { starred: boolean; report: WhatToLearnReport | null };
}) {
  const { salaryPeriods, salaryWords } = c.cards;
  const meta = [job.company, job.city, formatSalaryText(job.salaryText, salaryPeriods, salaryWords)].filter(Boolean).join(" · ");
  const posted = validDate(job.postedAt);
  const url = safeHttpsUrl(job.url); // https only, even if a bad value ever got this far
  return (
    <Shell c={c}>
      <Card className="relative overflow-hidden">
        <HeroScene />
        <div className="stagger relative">
        <p className="flex flex-wrap items-center gap-2">
          <Tag>{fill(c.jobs.detailFoundOn, { site: job.siteName })}</Tag>
          {posted && <span className="text-xs text-muted">{fill(c.jobs.cardPosted, { date: formatDay(locale, posted) })}</span>}
        </p>
        <h1 className="mt-3 break-words text-[1.75rem] leading-tight font-bold sm:text-4xl">{job.title}</h1>
        {meta && <p className="mt-1.5 break-words text-muted">{meta}</p>}
        {url && (
          <p className="mt-4">
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-10 items-center gap-1.5 font-bold text-heading underline underline-offset-4"
            >
              {c.jobs.detailOriginal}
              <ExternalLink size={16} aria-hidden="true" />
              <span className="sr-only">{c.jobs.srNewTab}</span>
            </a>
          </p>
        )}
        </div>
      </Card>

      <CompatSection compat={compat} c={c} />

      <Card>
        <EducateButton kind="external" id={job.id} educateAction={educateForJob} labels={c.jobs} copy={c.handoff} disabled={!profileId} />
      </Card>

      <Card>
        <JobViewTracker job={{ kind: "external", id: job.id, title: job.title, company: job.company ?? "" }} />
        <div className="mb-4">
          <JobSaveForm job={{ kind: "external", id: job.id, title: job.title, company: job.company ?? "" }} starred={saved?.starred ?? false} labels={c.jobs.history} />
        </div>
        <WhatToLearnPanel kind="external" id={job.id} labels={c.jobs.whatToLearn} initial={saved?.report ?? null} />
      </Card>

      {job.description && (
        <Card>
          <details>
            <summary className="cursor-pointer font-heading text-lg font-bold text-heading">{c.jobs.detailDescription}</summary>
            <p className="mt-2 text-xs text-muted">{c.jobs.detailDescriptionNote}</p>
            <p className="mt-3 break-words text-sm leading-relaxed whitespace-pre-line text-foreground">{job.description}</p>
          </details>
        </Card>
      )}
    </Shell>
  );
}

/** A job built from pasted text: the title, the match and the button. The text itself is not kept or shown again. */
export function PastedJobDetail({
  profile,
  url,
  compat,
  c,
  saved,
}: {
  profile: { id: string; title: string; company: string | null; city: string | null };
  url: string | null;
  compat: Compat | null;
  c: CareerDict;
  saved?: { starred: boolean; report: WhatToLearnReport | null };
}) {
  const meta = [profile.company, profile.city].filter(Boolean).join(" · ");
  const safeUrl = safeHttpsUrl(url);
  return (
    <Shell c={c}>
      <Card className="relative overflow-hidden">
        <HeroScene />
        <div className="stagger relative">
        <p>
          <Tag>{c.jobs.detailPasted}</Tag>
        </p>
        <h1 className="mt-3 break-words text-[1.75rem] leading-tight font-bold sm:text-4xl">{profile.title}</h1>
        {meta && <p className="mt-1.5 break-words text-muted">{meta}</p>}
        {safeUrl && (
          <p className="mt-4">
            <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 font-bold text-heading underline underline-offset-4">
              {c.jobs.detailOriginal}
              <ExternalLink size={16} aria-hidden="true" />
              <span className="sr-only">{c.jobs.srNewTab}</span>
            </a>
          </p>
        )}
        </div>
      </Card>

      <CompatSection compat={compat} c={c} />

      <Card>
        <EducateButton kind="profile" id={profile.id} educateAction={educateForJob} labels={c.jobs} copy={c.handoff} />
      </Card>

      <Card>
        <JobViewTracker job={{ kind: "pasted", id: profile.id, title: profile.title, company: profile.company ?? "" }} />
        <div className="mb-4">
          <JobSaveForm job={{ kind: "pasted", id: profile.id, title: profile.title, company: profile.company ?? "" }} starred={saved?.starred ?? false} labels={c.jobs.history} />
        </div>
        <WhatToLearnPanel kind="pasted" id={profile.id} labels={c.jobs.whatToLearn} initial={saved?.report ?? null} />
      </Card>
    </Shell>
  );
}
