import { router, Stack } from 'expo-router';
import { Pressable } from 'react-native';
import { Ionicons } from '@/components/icons';
import { useApp } from '@/lib/app-context';
import { theme } from '@/theme';

/**
 * Stack for every screen outside the four tabs. A feature adds screens just by creating files under
 * src/app/(more)/<feature>/ — no edits to this file or the root layout are needed.
 * Each screen sets its own title with <Stack.Screen options={{ title }} />.
 */
export default function MoreLayout() {
  return (
    <Stack
      screenOptions={({ navigation, route }) => ({
        headerShown: true,
        headerBackButtonDisplayMode: 'minimal',
        headerTintColor: theme.brand,
        headerTitleStyle: { fontFamily: 'Onest_700Bold', color: theme.ink },
        headerStyle: { backgroundColor: theme.background },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: theme.background },
        // A screen opened from a tab (CV, achievements, settings, company…) is the first screen of this stack, and iOS
        // draws no back button there even though the tabs are underneath: give it one. Deeper screens keep the native one.
        ...(navigation.getState()?.routes?.[0]?.key === route.key ? { headerLeft: () => <BackToTabs /> } : {}),
      })}
    />
  );
}

function BackToTabs() {
  const { t } = useApp();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('back')}
      hitSlop={12}
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      style={{ minWidth: 44, minHeight: 44, justifyContent: 'center', marginLeft: -8 }}
    >
      <Ionicons name="chevron-back" size={28} color={theme.brand} />
    </Pressable>
  );
}
