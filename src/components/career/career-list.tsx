import type { SupabaseClient } from "@supabase/supabase-js";
import { CareerCard } from "@/components/career/career-card";
import { Card } from "@/components/ui";
import { buildCareerCards, rankCareers, snapshotItems, type Lang } from "@/lib/career/careers-core";
import { recommendCareers } from "@/lib/career/careers";
import { trackCompat } from "@/lib/compat/snapshots";
import type { ProfileFacts } from "@/lib/linkedin/facts-types";
import type { SkillKey } from "@/lib/contracts";
import type { SkillOrigin } from "@/lib/compat/levels-core";
import type { Dict } from "@/lib/i18n/server";
import type { CareerDict } from "@/lib/i18n/career";

/** What the list needs; everything here belongs to the signed-in user. */
export type RecommendedCareersProps = {
  supabase: SupabaseClient;
  userId: string;
  lang: Lang;
  t: Dict;
  c: CareerDict;
  profile: { headline: string; declaredSkills: string[]; skills: string[] };
  facts: ProfileFacts;
  dream: string;
  levels: Map<SkillKey, number>;
  origins: Map<SkillKey, SkillOrigin>;
  /** careers the user already has in "your goals": not repeated here */
  excludeIds: string[];
};

/**
 * The recommended careers, sorted by how well the user fits. May call the AI once (and caches the answer), so the
 * page renders it inside <Suspense>. Records today's % for each career, for the "+N% since you started" line.
 */
export async function RecommendedCareers(props: RecommendedCareersProps) {
  const { c } = props;
  const suggestions = await recommendCareers({ supabase: props.supabase, userId: props.userId, lang: props.lang, t: props.t, profile: props.profile, facts: props.facts, dream: props.dream });
  const exclude = new Set(props.excludeIds);
  const roles = suggestions.roles.filter((r) => !r.id || !exclude.has(r.id));
  const ranked = rankCareers(roles, props.levels);

  const deltas = await trackCompat(props.supabase, props.userId, snapshotItems(ranked));
  const cards = buildCareerCards(ranked, {
    levels: props.levels,
    origins: props.origins,
    evidenceLabels: c.careers.evidence,
    deltas,
    experience: { facts: props.facts, format: c.careers.evidenceExperience },
  });
  const unsaved = cards.some((card) => !card.id);

  return (
    <div className="space-y-4">
      {suggestions.usedFallback && (
        <p role="note" className="rounded-2xl bg-sun-soft px-4 py-3 text-sm font-semibold text-sun-ink">
          {c.careers.fallbackNote}
        </p>
      )}
      {cards.length === 0 ? (
        <Card>
          <p className="text-sm text-muted">{c.careers.empty}</p>
        </Card>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {cards.map((card, i) => (
            <li key={card.id ?? `role-${i}`}>
              <CareerCard career={card} c={c} headingId={`career-rec-${i}`} />
            </li>
          ))}
        </ul>
      )}
      {unsaved && <p className="text-sm text-muted">{c.careers.notSavedNote}</p>}
    </div>
  );
}
