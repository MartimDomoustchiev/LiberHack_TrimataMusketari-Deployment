import Link from "next/link";
import { Globe, Link2 } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { JobSearch } from "@/components/career/job-search";
import { textLink } from "@/components/ui";
import { getCareerT } from "@/lib/career/t";
import { isV3Enabled } from "@/lib/contracts/flags";
import { dreamJobs } from "@/lib/jobs/dream";
import { fill } from "@/lib/jobs/format";

/**
 * Работа is one page: our own listings and, in this section, posts from other job sites (LinkedIn, dev.bg, jobtiger.bg,
 * zaplata.bg, found through the Apify actors or Claude Haiku web search). The posts already stored for the learner's
 * dream job come first; with nothing stored, the search for the dream runs by itself once a day (src/components/career/
 * job-search.tsx). Any other word can be searched here too. Signed-in learners only (never visitors or search engines);
 * posts open on the original site. Pasting a link to one post stays on /jobs (also the phone's share target).
 */
export async function OtherSitesSection({ supabase, userId }: { supabase: SupabaseClient; userId: string }) {
  if (!isV3Enabled()) return null;
  const [{ lang, c }, { dream, cards }] = await Promise.all([getCareerT(), dreamJobs(supabase, userId)]);
  const labels = c.jobs;

  return (
    <section aria-labelledby="other-sites" className="mt-12 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="other-sites" className="flex items-center gap-2 text-2xl font-bold sm:text-3xl">
            <Globe size={24} className="text-accent" aria-hidden="true" /> {labels.boardTitle}
          </h2>
          {dream && <p className="mt-1 text-muted">{fill(labels.boardNote, { dream })}</p>}
        </div>
        <Link href="/jobs" className={`${textLink} gap-1.5 text-sm font-bold text-brand hover:underline`}>
          <Link2 size={16} aria-hidden="true" /> {labels.linkTitle}
        </Link>
      </div>
      <JobSearch labels={labels} locale={lang === "bg" ? "bg-BG" : "en-GB"} dream={dream} stored={cards} />
    </section>
  );
}
