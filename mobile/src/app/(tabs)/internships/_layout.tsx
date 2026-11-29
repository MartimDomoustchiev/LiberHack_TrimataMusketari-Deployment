import { Stack } from 'expo-router';
import { useFeatureStrings } from '@/lib/feature-strings';
import { strings } from '@/features/internships/strings';
import { theme } from '@/theme';

/** Stack inside the Internships tab (board → listing → apply, and the tracker), so the tab bar stays. */
export const unstable_settings = { initialRouteName: 'index' };

export default function InternshipsLayout() {
  const s = useFeatureStrings(strings);
  return <Stack screenOptions={{
    headerShown: true,
    headerTintColor: theme.brand,
    headerTitleStyle: { fontFamily: 'Onest_700Bold', color: theme.ink },
    headerStyle: { backgroundColor: theme.background },
    headerShadowVisible: false,
    headerBackButtonDisplayMode: 'minimal',
    contentStyle: { backgroundColor: theme.background },
  }}>
    <Stack.Screen name="index" options={{ headerShown: false, title: s.tab }} />
    <Stack.Screen name="[id]/index" options={{ title: s.listingTitle }} />
    <Stack.Screen name="[id]/apply" options={{ title: s.applyTitle }} />
    <Stack.Screen name="applications" options={{ title: s.trackerTitle }} />
  </Stack>;
}
