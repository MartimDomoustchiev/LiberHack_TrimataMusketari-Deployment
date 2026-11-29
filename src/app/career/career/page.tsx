import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense, type CSSProperties } from "react";
import { Compass } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { SectionSkeleton } from "@/components/career/section-skeleton";
import "@/styles/career.css";
import { CareerDreamForm } from "@/components/career/career-dream-form";
import { MyPathsSection } from "@/components/career/my-paths-section";
import { PathsMenu } from "@/components/career/paths-menu";
import { PositionsSection } from "@/components/career/positions-section";
import { CertificatesSection } from "@/components/career/certificates-section";
import { LinkedInImportCard } from "@/components/career/linkedin-import-card";
import { MAX_DREAM_LENGTH } from "@/lib/ai/path";
import { requireV3Page } from "@/lib/career/guard";
import { loadCareerPaths } from "@/lib/career/career-tab";
import { getCareerT } from "@/lib/career/t";
import { needsProfileData } from "@/lib/career/careers-core";
import { getProfileFacts } from "@/lib/linkedin/facts";

// Some actions on this page wait for outside services (the LinkedIn import up to about 130 s, a new path, a pasted link).
export const maxDuration = 150;

export async function generateMetadata(): Promise<Metadata> {
  const { c } = await getCareerT();
  // scraped LinkedIn data and personal skill levels are shown here: never indexed
  return { title: c.careers.title, robots: { index: false, follow: false } };
}

/**
 * Career: the dream box, the person's paths (a drop-down of cards), the LinkedIn import when there is nothing to go by,
 * paste a job link, the jobs of the app ranked by fit (`?path=<id>` keeps the jobs of one path), the positions, and the
 * certificates for the skills.
 */
export default async function CareerTabPage() {
  const { supabase, user, profile } = await requireV3Page();
  if (profile.role === "employer") redirect("/dashboard");
  const { c } = await getCareerT();

  const [{ pathCards, levels }, facts] = await Promise.all([
    loadCareerPaths(supabase, user.id),
    getProfileFacts(supabase, user.id),
  ]);
  const noData = needsProfileData(facts, levels);

  return (
    <div className="relative isolate space-y-8">
      <div aria-hidden="true" className="cr-ambient">
        <i />
        <i />
      </div>
      <PageHeader icon={Compass} tone="lagoon" title={c.careers.title} subtitle={c.careers.sub} />

      {/* the one big action of the page; the paths below it arrive a beat later */}
      <div className="rise" style={{ "--i": 1 } as CSSProperties}>
        <CareerDreamForm labels={c.careers.dream} maxLength={MAX_DREAM_LENGTH} />
      </div>

      {pathCards.length > 0 && (
        <div className="rise" style={{ "--i": 2 } as CSSProperties}>
          <PathsMenu count={pathCards.length} c={c}>
            <MyPathsSection paths={pathCards} c={c} />
          </PathsMenu>
        </div>
      )}

      {noData && <LinkedInImportCard compact />}

      <Suspense fallback={<SectionSkeleton />}>
        <PositionsSection userId={user.id} />
      </Suspense>
      <Suspense fallback={null}>
        <CertificatesSection userId={user.id} />
      </Suspense>
    </div>
  );
}
