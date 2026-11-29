import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { BriefcaseBusiness } from "lucide-react";
import { JobLinkForm } from "@/components/career/job-link-form";
import { JobSearch } from "@/components/career/job-search";
import { PageHeader } from "@/components/ui";
import { requireV3Page } from "@/lib/career/guard";
import { getCareerT } from "@/lib/career/t";
import { dreamJobs } from "@/lib/jobs/dream";
import { readSharedParams } from "@/lib/jobs/share";
import "@/styles/career.css";

/** Also the time limit of the server actions used on this page (reading a link, reading pasted text: a model call can take up to 20 s). */
export const maxDuration = 120;

/** Job ads are shown only to the signed-in user who asked for them: the page is never indexed. */
export async function generateMetadata(): Promise<Metadata> {
  const { c } = await getCareerT();
  return { title: c.jobs.pageTitle, robots: { index: false, follow: false } };
}

/**
 * /jobs: search several job sites at once, or paste a link to one post (PARALLEL_PLAN.md DEN-6 and DEN-7).
 * `/jobs` is not in PROTECTED yet, so this page checks the flag and the sign-in itself (`requireV3Page`).
 * The phone's share sheet opens it as GET /jobs?link=…&text=…&title=… (the manifest's share_target); that only fills the
 * boxes, it never starts anything. `searchParams` is a promise in this version of Next.js.
 */
export default async function JobsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase, user, profile } = await requireV3Page();
  const [{ lang, c }, sp, dream] = await Promise.all([
    getCareerT(),
    searchParams,
    profile.role === "employer" ? Promise.resolve({ dream: null, cards: [] }) : dreamJobs(supabase, user.id),
  ]);
  const shared = readSharedParams(sp);
  const locale = lang === "bg" ? "bg-BG" : "en-GB";

  return (
    <div className="relative isolate mx-auto max-w-5xl">
      <div aria-hidden="true" className="cr-ambient">
        <i />
        <i />
      </div>
      <PageHeader title={c.jobs.pageTitle} subtitle={c.jobs.pageSubtitle} icon={BriefcaseBusiness} tone="lagoon" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start">
        <div className="rise min-w-0 lg:order-1" style={{ "--i": 1 } as CSSProperties}>
          {/* a shared link or text means the learner came to read one post: don't start a search for them */}
          <JobSearch labels={c.jobs} locale={locale} dream={shared.link || shared.text ? null : dream.dream} stored={dream.cards} />
        </div>
        {/* on a phone the search and the dream-job ads come first; a link that was just shared comes first instead */}
        <div className={`rise min-w-0 lg:order-2 ${shared.link || shared.text ? "order-first" : ""}`} style={{ "--i": 2 } as CSSProperties}>
          <JobLinkForm labels={c.jobs} initialLink={shared.link} initialText={shared.text} />
        </div>
      </div>
    </div>
  );
}
