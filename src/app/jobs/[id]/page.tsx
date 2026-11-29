import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExternalJobDetail } from "@/components/career/job-detail";
import { requireV3Page } from "@/lib/career/guard";
import { jobFlags } from "@/lib/jobs/history";
import { getCareerT } from "@/lib/career/t";
import { loadExternalJobPage } from "@/lib/jobs/job-page";
import { pageDeps } from "@/lib/jobs/server";

/**
 * An ad without a tech stack is read by the model on its first visit (up to 20 s). The page's maxDuration is also the
 * timeout of every server action used on it, so it is the limit of "Educate me" too, which (when it has to build a
 * whole learning path first, ALE-2: about 60 s) needs the longest of the two. 60 s is the most a Hobby plan allows.
 */
export const maxDuration = 60;

/** The title of an ad is not put in the metadata: the page is private to the user who asked for it, and never indexed. */
export async function generateMetadata(): Promise<Metadata> {
  const { c } = await getCareerT();
  return { title: c.jobs.pageTitle, robots: { index: false, follow: false } };
}

/**
 * /jobs/[id]: one ad from another site, with the compatibility bar, strengths and gaps, the link to the original post
 * and "Educate me for this job". The ad must be in one of the signed-in user's OWN searches or link imports; anything
 * else is a 404 (ids of other people's ads are never confirmed or denied). `params` is a promise in this version of Next.js.
 */
export default async function ExternalJobPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ supabase, user }, { id }, { lang, t, c }] = await Promise.all([requireV3Page(), params, getCareerT()]);
  const result = await loadExternalJobPage(pageDeps(supabase, user.id, t, lang), { userId: user.id, jobId: id });
  if (!result.ok) {
    if (result.reason === "not-found") notFound();
    // the tables are missing or the database hiccuped: a calm message instead of a crash or a blank page
    return (
      <div className="mx-auto max-w-3xl">
        <p role="status" className="rounded-2xl bg-surface-2 px-4 py-3 text-heading">
          {result.reason === "not-ready" ? c.common.notReady : c.common.errGeneric}
        </p>
      </div>
    );
  }
  const { job, compat, profileId } = result.data;
  const saved = await jobFlags(supabase, user.id, { kind: "external", id: job.id });
  return <ExternalJobDetail job={job} compat={compat} profileId={profileId} c={c} locale={lang === "bg" ? "bg-BG" : "en-GB"} saved={saved} />;
}
