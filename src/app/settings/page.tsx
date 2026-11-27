import { ActionForm } from "@/components/action-form";
import { updateSettings } from "@/app/actions/profile";
import { ProfileFields } from "@/components/profile-fields";
import { Card, PageHeader } from "@/components/ui";
import { requireOnboarded } from "@/lib/session";

export default async function SettingsPage() {
  const { profile } = await requireOnboarded();
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="Settings" subtitle="Update your profile and choose who can find you." />
      <Card>
        <ActionForm action={updateSettings} submitLabel="Save" pendingLabel="Saving…">
          <ProfileFields profile={profile} />
        </ActionForm>
      </Card>
    </div>
  );
}
