import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PastedJobDetail } from "@/components/career/job-detail";
import { requireV3Page } from "@/lib/career/guard";
import { getCareerT } from "@/lib/career/t";
import { loadPastedJobPage } from "@/lib/jobs/job-page";
import { jobFlags } from "@/lib/jobs/history";
import { pageDeps } from "@/lib/jobs/server";

/** The page's maxDuration is the timeout of the "Educate me" action on it (it may have to build a whole learning path first). */
export const maxDuration = 60;

export async function generateMetadata(): Promise<Metadata> {
  const { c } = await getCareerT();
  return { title: c.jobs.pageTitle, robots: { index: false, follow: false } };
}

/**
 * /jobs/pasted/[id]: a job built from text the person pasted (no scraping). Same page as an ad from another site, without
 * a description or an original post: only the title, the match and the "Educate me" button. `params` is a promise.
 */
export default async function PastedJobPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ supabase, user }, { id }, { lang, t, c }] = await Promise.all([requireV3Page(), params, getCareerT()]);
  const result = await loadPastedJobPage(pageDeps(supabase, user.id, t, lang), { profileId: id });
  if (!result.ok) {
    if (result.reason === "not-found") notFound();
    return (
      <div className="mx-auto max-w-3xl">
        <p role="status" className="rounded-2xl bg-surface-2 px-4 py-3 text-heading">
          {result.reason === "not-ready" ? c.common.notReady : c.common.errGeneric}
        </p>
      </div>
    );
  }
  const { profile, url, compat } = result.data;
  const saved = await jobFlags(supabase, user.id, { kind: "pasted", id: profile.id });
  return <PastedJobDetail profile={profile} url={url} compat={compat} c={c} saved={saved} />;
}
