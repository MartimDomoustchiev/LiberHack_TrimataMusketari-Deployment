import { Stack } from 'expo-router';
import { Card } from '@/components';
import { CompanyEditor } from '@/features/settings/CompanyEditor';
import { Heading } from '@/features/settings/controls';
import { ProfileLoader } from '@/features/settings/ProfileLoader';
import { strings } from '@/features/settings/strings';
import { useFeatureStrings } from '@/lib/feature-strings';

/** Company settings (website: /company/settings): the company name, what it does and its website. */
export default function CompanySettings() {
  const s = useFeatureStrings(strings);
  return (
    <>
      <Stack.Screen options={{ title: s.companySettingsTitle }} />
      <ProfileLoader>
        {(profile, reload) => <Card>
          <Heading sub={s.companySub}>{s.company}</Heading>
          <CompanyEditor profile={profile} reload={reload} />
        </Card>}
      </ProfileLoader>
    </>
  );
}
