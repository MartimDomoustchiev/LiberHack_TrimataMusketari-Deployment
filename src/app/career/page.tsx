import { Suspense } from "react";
import type { Metadata } from "next";
import type { SupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { Compass } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { CareerCard } from "@/components/career/career-card";
import { CareerDreamForm } from "@/components/career/career-dream-form";
import { MAX_DREAM_LENGTH } from "@/lib/ai/path";
import { CareerChosen } from "@/components/career/career-chosen";
import { RecommendedCareers } from "@/components/career/career-list";
import { CertificatesSection } from "@/components/career/certificates-section";
import { LinkedInImportCard } from "@/components/career/linkedin-import-card";
import { PositionsSection } from "@/components/career/positions-section";
import { requireV3Page } from "@/lib/career/guard";
import { getCareerT } from "@/lib/career/t";
import { buildCareerCards, needsProfileData, rankCareers, snapshotItems, splitOwnCards } from "@/lib/career/careers-core";
import { loadOwnRoles } from "@/lib/career/interests";
import { loadSkillProfile } from "@/lib/compat/levels";
import { trackCompat } from "@/lib/compat/snapshots";
import { getProfileFacts } from "@/lib/linkedin/facts";

// The compact LinkedIn import card on this page runs a server action that waits for Apify (up to about 130 s).
// A server action is limited by the maxDuration of the page that uses it, like on the onboarding page.
export const maxDuration = 150;

export async function generateMetadata(): Promise<Metadata> {
  const { c } = await getCareerT();
  // scraped LinkedIn data and personal skill levels are shown here: never indexed
  return { title: c.careers.title, robots: { index: false, follow: false } };
}

/** The person's own dream, if they have one: the dream of their current path (their own row). */
async function pathDream(supabase: SupabaseClient, userId: string): Promise<string> {
  try {
    const { data } = await supabase.from("paths").select("dream").eq("user_id", userId).eq("is_active", true).maybeSingle();
    return typeof data?.dream === "string" ? data.dream : "";
  } catch {
    return "";
  }
}

function ListSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-busy="true" className="grid animate-pulse gap-4 lg:grid-cols-2">
      <div className="h-64 rounded-2xl bg-surface shadow-card" />
      <div className="h-64 rounded-2xl bg-surface shadow-card" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export default async function CareerPage() {
  const { supabase, user, profile } = await requireV3Page();
  if (profile.role === "employer") redirect("/dashboard");
  const { lang, t, c } = await getCareerT();

  const [skills, facts, own, dream] = await Promise.all([
    loadSkillProfile(supabase, user.id),
    getProfileFacts(supabase, user.id),
    loadOwnRoles(supabase, user.id),
    pathDream(supabase, user.id),
  ]);
  const { levels, origins } = skills;

  // the careers the person chose or added: no AI needed, so they show at once
  const ownRanked = rankCareers(own.roles, levels);
  const ownDeltas = await trackCompat(supabase, user.id, snapshotItems(ownRanked));
  const ownCards = buildCareerCards(
    ownRanked.map((r) => ({ ...r, id: r.id as string | null })),
    { levels, origins, evidenceLabels: c.careers.evidence, deltas: ownDeltas, experience: { facts, format: c.careers.evidenceExperience } },
  );
  const { chosen: chosenCard, goals: goalCards } = splitOwnCards(ownCards, own.chosen?.id ?? null);
  // the path built for the chosen career (if there is one): the chosen card can delete it
  const chosenPathId = chosenCard?.id
    ? ((await supabase.from("paths").select("id").eq("user_id", user.id).eq("target_job_id", chosenCard.id).limit(1).maybeSingle()).data?.id ?? null)
    : null;
  const noData = needsProfileData(facts, levels);

  return (
    <div className="space-y-8">
      <PageHeader icon={Compass} tone="lagoon" title={c.careers.title} subtitle={c.careers.sub} />

      <CareerDreamForm labels={c.careers.dream} maxLength={MAX_DREAM_LENGTH} />

      {noData && <LinkedInImportCard compact />}

      {chosenCard && <CareerChosen career={chosenCard} c={c} showPath={profile.role === "youth"} pathId={chosenPathId} />}

      {goalCards.length > 0 && (
        <section aria-labelledby="career-goals" className="space-y-4">
          <div>
            <h2 id="career-goals" className="font-heading text-xl font-bold text-heading">
              {c.careers.yourGoals}
            </h2>
            <p className="mt-0.5 text-sm text-muted">{c.careers.yourGoalsSub}</p>
          </div>
          <ul className="grid gap-4 lg:grid-cols-2">
            {goalCards.map((card, i) => (
              <li key={card.id ?? `goal-${i}`}>
                <CareerCard career={card} c={c} headingId={`career-goal-${i}`} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="career-recommended" className="space-y-4">
        <div>
          <h2 id="career-recommended" className="font-heading text-xl font-bold text-heading">
            {c.careers.recommended}
          </h2>
          <p className="mt-0.5 text-sm text-muted">{c.careers.recommendedSub}</p>
        </div>
        <Suspense fallback={<ListSkeleton label={c.careers.loading} />}>
          <RecommendedCareers
            supabase={supabase}
            userId={user.id}
            lang={lang}
            t={t}
            c={c}
            profile={{ headline: profile.headline, declaredSkills: profile.declared_skills, skills: profile.skills }}
            facts={facts}
            dream={dream}
            levels={levels}
            origins={origins}
            excludeIds={own.roles.map((r) => r.id)}
          />
        </Suspense>
      </section>

      <Suspense fallback={null}>
        <PositionsSection userId={user.id} />
      </Suspense>
      <Suspense fallback={null}>
        <CertificatesSection userId={user.id} />
      </Suspense>
    </div>
  );
}
