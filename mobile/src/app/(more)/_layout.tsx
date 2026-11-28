import { Stack } from 'expo-router';
import { theme } from '@/theme';

/**
 * Stack for every screen outside the five tabs. A feature adds screens just by creating files under
 * src/app/(more)/<feature>/ — no edits to this file or the root layout are needed.
 * Each screen sets its own title with <Stack.Screen options={{ title }} />.
 */
export default function MoreLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerTintColor: theme.brand,
        headerTitleStyle: { fontFamily: 'Onest_700Bold', color: theme.ink },
        headerStyle: { backgroundColor: theme.background },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: theme.background },
      }}
    />
  );
}
