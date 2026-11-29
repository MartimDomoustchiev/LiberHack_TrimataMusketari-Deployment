import type { ReactNode } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { JobLinkForm } from "@/components/career/job-link-form";
import { JobSearch } from "@/components/career/job-search";
import { getCareerT } from "@/lib/career/t";
import { jobsBoardFeed } from "@/lib/jobs/dream";

/** Search and the initial board feed for signed-in learners. */
export async function OtherSitesSection({ supabase, userId, children }: {
  supabase: SupabaseClient; userId: string; children: ReactNode;
}) {
  const [{ lang, c }, { dream, cards, hasDreamMatches }] = await Promise.all([getCareerT(), jobsBoardFeed(supabase, userId)]);

  return (
    <div className="mt-10 min-w-0 [&_a]:min-h-11 [&_a]:min-w-11 [&_select]:min-h-11">
      <JobSearch labels={c.jobs} locale={lang === "bg" ? "bg-BG" : "en-GB"} dream={dream} stored={cards}
        board={{ hasDreamMatches, content: <>
          <JobLinkForm labels={c.jobs} initialLink={null} initialText={null} />
          {children}
        </> }} />
    </div>
  );
}
