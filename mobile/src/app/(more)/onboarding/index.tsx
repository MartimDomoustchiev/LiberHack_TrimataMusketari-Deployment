import { Redirect, Stack } from 'expo-router';
import { Action } from '@/components';
import { needsOnboarding } from '@/features/settings/onboarding';
import { OnboardingForm } from '@/features/settings/OnboardingForm';
import { ProfileLoader } from '@/features/settings/ProfileLoader';
import { strings } from '@/features/settings/strings';
import { useFeatureStrings } from '@/lib/feature-strings';
import { supabase } from '@/lib/supabase';

export default function Onboarding() {
  const s = useFeatureStrings(strings);
  return (
    <>
      {/* Tabs require a completed profile. The form also offers sign-out. */}
      <Stack.Screen options={{ title: s.onboarding, headerBackVisible: false, headerLeft: () => null, gestureEnabled: false }} />
      <ProfileLoader fallbackAction={<Action secondary label={s.signOut} onPress={() => void supabase.auth.signOut()} />}>
        {profile => needsOnboarding(profile) ? <OnboardingForm profile={profile} /> : <Redirect href="/" />}
      </ProfileLoader>
    </>
  );
}
