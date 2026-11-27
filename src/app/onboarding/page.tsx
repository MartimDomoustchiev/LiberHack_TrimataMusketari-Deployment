import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { completeOnboarding } from "@/app/actions/profile";
import { ProfileFields } from "@/components/profile-fields";
import { Briefcase, Building, Sparkles } from "lucide-react";
import { Card, PageHeader } from "@/components/ui";
import { DreamPicker } from "@/components/dream-picker";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Get started" };

export default async function OnboardingPage() {
  const { profile } = await requireUser();
  if (profile.onboarded) redirect("/dashboard");

  const copy = {
    youth: ["Let's build your path", "Tell us a bit about you and the job you dream of. We'll create your step-by-step path."],
    experienced: ["Set up your profile", "Show what you're good at and what you're open to, so the right people can find you."],
    employer: ["Tell us about your company", "Candidates will see this when you message them."],
  }[profile.role];

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader
        title={copy[0]}
        subtitle={copy[1]}
        icon={profile.role === "youth" ? Sparkles : profile.role === "experienced" ? Briefcase : Building}
        tone={profile.role === "youth" ? "flame" : profile.role === "experienced" ? "lagoon" : "sun"}
      />
      <Card>
        <ActionForm
          action={completeOnboarding}
          submitLabel={profile.role === "youth" ? "Create my path" : "Finish"}
          pendingLabel={profile.role === "youth" ? "Building your path…" : "Saving…"}
        >
          {profile.role === "youth" && <DreamPicker />}
          <ProfileFields profile={profile} onboarding />
        </ActionForm>
      </Card>
    </div>
  );
}
