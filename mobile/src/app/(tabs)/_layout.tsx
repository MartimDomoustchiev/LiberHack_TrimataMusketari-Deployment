import { Ionicons } from '@/components/icons';
import { Redirect, Tabs } from 'expo-router';
import { needsOnboarding } from '@/features/settings/onboarding';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { strings as internships } from '@/features/internships/strings';
import { useApp } from '@/lib/app-context';
import { theme } from '@/theme';

type TabProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];
function TabBar({ state, navigateToTab, descriptors }: TabProps) {
  const insets = useSafeAreaInsets();
  const icons = ['map-outline', 'briefcase-outline', 'clipboard-outline', 'trophy-outline', 'person-outline'] as const;
  return <View style={{ flexDirection: 'row', backgroundColor: theme.card, padding: 8,
    paddingLeft: insets.left + 8, paddingRight: insets.right + 8,
    paddingBottom: Math.max(insets.bottom, 8), borderTopWidth: 1, borderColor: theme.border }}>
    {state.routes.map((route, index) => {
      const active = index === state.index;
      const label = String(descriptors[route.key].options.title ?? route.name);
      return <Pressable key={route.key} accessibilityRole="tab" accessibilityLabel={label}
        accessibilityState={{ selected: active }} onPress={() => navigateToTab(route.key)}
        style={{ flex: 1, minWidth: 44, minHeight: 52, paddingVertical: 4, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
          backgroundColor: active ? theme.brand : 'transparent' }}>
        <Ionicons name={icons[index]} size={21} color={active ? '#fff' : theme.text} />
        <Text style={{ color: active ? '#fff' : theme.text, fontFamily: 'Onest_600SemiBold', fontSize: 12, textAlign: 'center' }}>
          {label}
        </Text>
      </Pressable>;
    })}
  </View>;
}
export default function TabLayout() {
  const { t, language, data } = useApp();
  // a young person who signed up but never finished the website's onboarding form does it here first
  if (needsOnboarding(data?.profile)) return <Redirect href="/onboarding" />;
  // the tabs have no header; each tab screen keeps its own top inset (Screen `tab`, the map's root)
  return <Tabs tabBar={props => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
    <Tabs.Screen name="index" options={{ title: t('map') }} />
    <Tabs.Screen name="internships" options={{ title: internships[language].tab }} />
    <Tabs.Screen name="quests" options={{ title: t('quests') }} />
    <Tabs.Screen name="league" options={{ title: t('league') }} />
    <Tabs.Screen name="profile" options={{ title: t('profile') }} />
  </Tabs>;
}
