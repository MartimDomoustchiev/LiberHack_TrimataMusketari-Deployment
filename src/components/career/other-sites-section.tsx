import Link from "next/link";
import { ArrowRight, Globe } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { JobCard } from "@/components/career/job-card";
import { btn, textLink } from "@/components/ui";
import { getCareerT } from "@/lib/career/t";
import { isV3Enabled } from "@/lib/contracts/flags";
import { dreamJobs } from "@/lib/jobs/dream";
import { fill } from "@/lib/jobs/format";

/**
 * Under our own listings on the board: ads for the learner's dream job from other job sites, as short cards that open
 * the original site. Signed-in learners only (never for visitors or search engines). Uses only what is already stored;
 * the fresh search lives on /jobs.
 */
export async function OtherSitesSection({ supabase, userId }: { supabase: SupabaseClient; userId: string }) {
  if (!isV3Enabled()) return null;
  const [{ lang, c }, { dream, cards }] = await Promise.all([getCareerT(), dreamJobs(supabase, userId, 4)]);
  if (!dream) return null;
  const labels = c.jobs;
  const locale = lang === "bg" ? "bg-BG" : "en-GB";

  return (
    <section aria-labelledby="other-sites" className="mt-12 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="other-sites" className="flex items-center gap-2 text-2xl font-bold sm:text-3xl">
            <Globe size={24} className="text-accent" aria-hidden="true" /> {labels.boardTitle}
          </h2>
          <p className="mt-1 text-muted">{fill(labels.boardNote, { dream })}</p>
        </div>
        {cards.length > 0 && (
          <Link href="/jobs" className={`${textLink} gap-1.5 font-bold text-brand hover:underline`}>
            {labels.boardMore} <ArrowRight size={16} aria-hidden="true" />
          </Link>
        )}
      </div>
      {cards.length > 0 ? (
        <ul className="space-y-3">
          {cards.map((card) => <JobCard key={card.key} card={card} labels={labels} locale={locale} />)}
        </ul>
      ) : (
        <Link href="/jobs" className={`${btn} w-full sm:w-auto`}>
          {fill(labels.boardFind, { dream })} <ArrowRight size={16} aria-hidden="true" />
        </Link>
      )}
    </section>
  );
}
