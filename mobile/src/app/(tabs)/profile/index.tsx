import { Redirect } from 'expo-router';
import { needsOnboarding } from '@/features/settings/onboarding';
import { ProfileLoader } from '@/features/settings/ProfileLoader';
import { SettingsPanel } from '@/features/settings/SettingsPanel';

/** Profile, account, language and sign-out: the same panel the settings screen had. */
export default function Profile() {
  return (
    <ProfileLoader>
      {(profile, reload) => needsOnboarding(profile)
        ? <Redirect href="/onboarding" />
        : <SettingsPanel profile={profile} reload={reload} />}
    </ProfileLoader>
  );
}
