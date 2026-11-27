import { Redirect, Stack } from 'expo-router';
import { needsOnboarding } from '@/features/settings/onboarding';
import { ProfileLoader } from '@/features/settings/ProfileLoader';
import { SettingsPanel } from '@/features/settings/SettingsPanel';
import { strings } from '@/features/settings/strings';
import { useFeatureStrings } from '@/lib/feature-strings';

export default function Settings() {
  const s = useFeatureStrings(strings);
  return (
    <>
      <Stack.Screen options={{ title: s.settings }} />
      <ProfileLoader>
        {(profile, reload) => needsOnboarding(profile)
          ? <Redirect href="/onboarding" />
          : <SettingsPanel profile={profile} reload={reload} />}
      </ProfileLoader>
    </>
  );
}
