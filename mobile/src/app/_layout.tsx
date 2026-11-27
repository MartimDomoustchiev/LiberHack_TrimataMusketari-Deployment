import { Stack, useSegments } from 'expo-router';
import { useFonts, Onest_400Regular, Onest_600SemiBold, Onest_700Bold } from '@expo-google-fonts/onest';
import { Text, View } from 'react-native';
import { Action, styles } from '@/components';
import { AppProvider, useApp } from '@/lib/app-context';
import { configurationError } from '@/lib/supabase';

// After sign-in (or when a screen becomes unavailable) go to the tabs — the Map — not the first screen found.
export const unstable_settings = { anchor: '(tabs)' };

function Routes() {
  const { session, data, loading, error, refresh, t } = useApp();
  const segments = useSegments();
  const galleryEnabled = process.env.EXPO_PUBLIC_GALLERY === '1';
  const viewingGallery = galleryEnabled && segments[0] === 'gallery';
  if (!viewingGallery && (configurationError || loading || (error && session && !data))) {
    return <View style={[styles.screen, { justifyContent: 'center' }]}>
      <Text style={styles.title}>{configurationError || (loading ? t('loading') : t('error'))}</Text>
      {error && !loading && <Action label={t('retry')} onPress={() => void refresh()} />}
    </View>;
  }
  return <Stack screenOptions={{ headerShown: false }}>
    <Stack.Protected guard={!session}><Stack.Screen name="sign-in" /></Stack.Protected>
    {/* review-only art gallery: unreachable (and never a fallback route) unless EXPO_PUBLIC_GALLERY=1 */}
    <Stack.Protected guard={galleryEnabled}><Stack.Screen name="gallery" /></Stack.Protected>
    <Stack.Protected guard={!!session && data?.profile.role === 'youth'}>
      <Stack.Screen name="(tabs)" />
      {/* every screen under src/app/(more)/ (log, CV, messages, network, settings…) */}
      <Stack.Screen name="(more)" />
    </Stack.Protected>
    <Stack.Protected guard={!!session && !!data && data.profile.role !== 'youth'}>
      <Stack.Screen name="employer" />
    </Stack.Protected>
  </Stack>;
}
export default function RootLayout() {
  const [loaded, error] = useFonts({ Onest_400Regular, Onest_600SemiBold, Onest_700Bold });
  if (!loaded && !error) return null;
  return <AppProvider><Routes /></AppProvider>;
}
