import { Redirect, Tabs } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@/components/icons';
import { useUnreadCount } from '@/features/messages/unread';
import { strings } from '@/features/navigation/strings';
import { strings as peopleStrings } from '@/features/people/strings';
import { needsOnboarding } from '@/features/settings/onboarding';
import { useApp } from '@/lib/app-context';
import { theme } from '@/theme';

const icons: Record<string, string> = {
  index: 'home-outline', map: 'map-outline', internships: 'briefcase-outline',
  people: 'people-outline', profile: 'person-outline',
};

type TabProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

function TabBar({ state, navigateToTab, descriptors, unread }: TabProps & { unread: number }) {
  const insets = useSafeAreaInsets();
  const { language } = useApp();
  const s = peopleStrings[language];
  return <View accessibilityRole="tablist" style={[bar.root, {
    paddingLeft: Math.max(insets.left, 4), paddingRight: Math.max(insets.right, 4),
    paddingBottom: Math.max(insets.bottom, 6),
  }]}>
    {state.routes.map((route, index) => {
      const active = index === state.index;
      const label = descriptors[route.key].options.title ?? route.name;
      const count = route.name === 'people' ? unread : 0;
      const color = active ? '#fff' : theme.text;
      return <Pressable key={route.key} accessibilityRole="tab"
        accessibilityLabel={count > 0 ? s.unread(label, count) : label}
        accessibilityState={{ selected: active }} onPress={() => navigateToTab(route.key)}
        style={[bar.tab, active && bar.active]}>
        <View>
          <Ionicons name={icons[route.name]} size={21} color={color} />
          {count > 0 && <View style={bar.badge}>
            <Text maxFontSizeMultiplier={1.2} style={bar.badgeText}>{count > 99 ? '99+' : count}</Text>
          </View>}
        </View>
        <Text maxFontSizeMultiplier={1.6} style={[bar.label, { color }]}>{label}</Text>
      </Pressable>;
    })}
  </View>;
}

function YouthTabs() {
  const { language } = useApp();
  const s = strings[language];
  const unread = useUnreadCount();
  return <Tabs tabBar={props => <TabBar {...props} unread={unread} />} screenOptions={{ headerShown: false }}>
    <Tabs.Screen name="index" options={{ title: s.home }} />
    <Tabs.Screen name="map" options={{ title: s.learn }} />
    <Tabs.Screen name="internships" options={{ title: s.work }} />
    <Tabs.Screen name="people" options={{ title: s.people }} />
    <Tabs.Screen name="profile" options={{ title: s.profile }} />
  </Tabs>;
}

export default function TabLayout() {
  const { data } = useApp();
  if (needsOnboarding(data?.profile)) return <Redirect href="/onboarding" />;
  return <YouthTabs />;
}

const bar = StyleSheet.create({
  root: {
    flexDirection: 'row', backgroundColor: theme.card, paddingTop: 6,
    borderTopWidth: 1, borderColor: theme.border,
  },
  tab: {
    flex: 1, minWidth: 44, minHeight: 52, paddingVertical: 6, gap: 3, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center',
  },
  active: { backgroundColor: theme.brand },
  label: { alignSelf: 'stretch', textAlign: 'center', fontFamily: 'Onest_600SemiBold', fontSize: 12 },
  badge: {
    position: 'absolute', top: -5, left: 14, minWidth: 16, minHeight: 16,
    paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center',
    borderRadius: 10, borderWidth: 1, borderColor: theme.card, backgroundColor: theme.ink,
  },
  badgeText: { color: theme.card, fontFamily: 'Onest_700Bold', fontSize: 9 },
});
