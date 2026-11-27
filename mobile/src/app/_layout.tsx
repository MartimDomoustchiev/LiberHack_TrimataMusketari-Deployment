import { Stack } from 'expo-router';
import { useFonts, Onest_400Regular, Onest_600SemiBold, Onest_700Bold } from '@expo-google-fonts/onest';
import { Text, View } from 'react-native';
import { Action, styles } from '@/components';
import { AppProvider, useApp } from '@/lib/app-context';
import { configurationError } from '@/lib/supabase';

function Routes() {
  const { session, data, loading, error, refresh, t } = useApp();
  if (configurationError || loading || (error && session && !data)) {
    return <View style={[styles.screen, { justifyContent: 'center' }]}>
      <Text style={styles.title}>{configurationError || (loading ? t('loading') : t('error'))}</Text>
      {error && !loading && <Action label={t('retry')} onPress={() => void refresh()} />}
    </View>;
  }
  return <Stack screenOptions={{ headerShown: false }}>
    <Stack.Protected guard={!session}><Stack.Screen name="sign-in" /></Stack.Protected>
    <Stack.Protected guard={!!session && data?.profile.role === 'youth'}>
      <Stack.Screen name="(tabs)" />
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
