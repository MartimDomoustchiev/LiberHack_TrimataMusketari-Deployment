import { router, Stack, usePathname } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '@/lib/app-context';
import { theme } from '@/theme';

/**
 * The CV tab, like the website's CV section: two tabs at the top, the AI CV builder and the achievements it is written
 * from. Opening an achievement or editing the CV goes on the stack outside the tabs, with a back button.
 */
export const unstable_settings = { anchor: 'index' };

function SectionHeader() {
  const { t } = useApp();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const tabs = [{ href: '/cv', label: t('cvBuilder') }, { href: '/cv/log', label: t('achievements') }] as const;
  const active = pathname.startsWith('/cv/log') ? '/cv/log' : '/cv';
  return <View style={{ backgroundColor: theme.background, paddingTop: insets.top + 8, paddingBottom: 10,
    paddingLeft: insets.left + 20, paddingRight: insets.right + 20, gap: 10 }}>
    <Text accessibilityRole="header" style={{ fontFamily: 'Onest_700Bold', fontSize: 26, color: theme.ink }}>{t('cv')}</Text>
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 6, padding: 4, borderRadius: 999,
      backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border, alignSelf: 'flex-start' }}>
      {tabs.map(tab => {
        const on = active === tab.href;
        return <Pressable key={tab.href} accessibilityRole="tab" accessibilityState={{ selected: on }}
          onPress={() => { if (!on) router.replace(tab.href); }}
          style={{ minHeight: 40, paddingHorizontal: 18, borderRadius: 999, justifyContent: 'center',
            backgroundColor: on ? theme.ink : 'transparent' }}>
          <Text style={{ fontFamily: 'Onest_700Bold', fontSize: 14, color: on ? theme.card : theme.ink }}>{tab.label}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}

export default function CvLayout() {
  return <Stack screenOptions={{
    header: () => <SectionHeader />,
    animation: 'none',
    contentStyle: { backgroundColor: theme.background },
  }}>
    <Stack.Screen name="index" />
    <Stack.Screen name="log" />
  </Stack>;
}
