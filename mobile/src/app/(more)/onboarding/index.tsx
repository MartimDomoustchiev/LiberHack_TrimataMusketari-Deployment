import { Redirect, Stack } from 'expo-router';
import { needsOnboarding } from '@/features/settings/onboarding';
import { OnboardingForm } from '@/features/settings/OnboardingForm';
import { ProfileLoader } from '@/features/settings/ProfileLoader';
import { strings } from '@/features/settings/strings';
import { useFeatureStrings } from '@/lib/feature-strings';

export default function Onboarding() {
  const s = useFeatureStrings(strings);
  return (
    <>
      {/* like the website, onboarding has to be finished before the rest of the app: no way back */}
      <Stack.Screen options={{ title: s.onboarding, headerBackVisible: false, gestureEnabled: false }} />
      <ProfileLoader>
        {profile => needsOnboarding(profile) ? <OnboardingForm profile={profile} /> : <Redirect href="/" />}
      </ProfileLoader>
    </>
  );
}
