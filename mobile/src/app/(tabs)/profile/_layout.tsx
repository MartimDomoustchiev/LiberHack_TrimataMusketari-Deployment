import { Stack } from 'expo-router';
import { useApp } from '@/lib/app-context';
import { theme } from '@/theme';

/** The Profile tab: the person's profile and settings (on the website, the avatar at the top right opens them). */
export default function ProfileLayout() {
  const { t } = useApp();
  return <Stack screenOptions={{
    headerShown: true,
    title: t('profile'),
    headerTintColor: theme.brand,
    headerTitleStyle: { fontFamily: 'Onest_700Bold', color: theme.ink },
    headerStyle: { backgroundColor: theme.background },
    headerShadowVisible: false,
    contentStyle: { backgroundColor: theme.background },
  }} />;
}
