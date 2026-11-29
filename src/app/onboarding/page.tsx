import { redirect } from "next/navigation";
import { Briefcase, Building, Sparkles } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { completeOnboarding } from "@/app/actions/profile";
import { ProfileFields } from "@/components/profile-fields";
import { Card, PageHeader } from "@/components/ui";
import { DreamPicker } from "@/components/dream-picker";
import { LinkedInImportCard } from "@/components/career/linkedin-import-card";
import { OnboardingProgress } from "@/components/onboarding-progress";
import { requireUser } from "@/lib/session";
import { getT } from "@/lib/i18n/server";

// The LinkedIn card on this page runs a server action that waits for Apify for up to two minutes (120 s run + 10 s
// request margin + saving). A server action is limited by the maxDuration of the PAGE that uses it (see
// node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/02-route-segment-config/maxDuration.md).
export const maxDuration = 150;

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.onboarding };
}

export default async function OnboardingPage() {
  const { profile } = await requireUser();
  if (profile.onboarded) redirect("/dashboard");
  const { t } = await getT();
  const o = t.onboarding;
  const isYouth = profile.role === "youth";

  return (
    <div className="stagger mx-auto max-w-xl">
      <PageHeader
        title={o.title[profile.role]}
        subtitle={o.sub[profile.role]}
        icon={isYouth ? Sparkles : profile.role === "experienced" ? Briefcase : Building}
        tone={isYouth ? "flame" : profile.role === "experienced" ? "lagoon" : "sun"}
      />
      <LinkedInImportCard />
      <Card>
        <OnboardingProgress>
        <ActionForm action={completeOnboarding} submitLabel={isYouth ? o.createPath : o.finish} pendingLabel={isYouth ? o.building : t.common.saving}>
          {isYouth && (
            <DreamPicker text={{ label: o.dreamLabel, placeholder: o.dreamPlaceholder, ideas: o.dreamIdeas, hint: o.dreamHint, suggestions: o.suggestions }} />
          )}
          <ProfileFields profile={profile} t={t} onboarding />
        </ActionForm>
        </OnboardingProgress>
      </Card>
    </div>
  );
}
