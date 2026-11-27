import { Settings } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { updateSettings } from "@/app/actions/profile";
import { ProfileFields } from "@/components/profile-fields";
import { Card, PageHeader } from "@/components/ui";
import { requireOnboarded } from "@/lib/session";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.settings };
}

export default async function SettingsPage() {
  const { profile } = await requireOnboarded();
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader icon={Settings} tone="night" title={t.settings.title} subtitle={t.settings.sub} />
      <Card>
        <ActionForm action={updateSettings} submitLabel={t.common.save} pendingLabel={t.common.saving}>
          <ProfileFields profile={profile} t={t} />
        </ActionForm>
      </Card>
    </div>
  );
}
