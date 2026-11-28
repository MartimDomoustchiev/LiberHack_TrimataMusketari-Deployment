import { router, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { Card, styles } from '@/components';
import { Ionicons } from '@/components/icons';
import { useApp } from '@/lib/app-context';
import { theme } from '@/theme';
import { entries as cvEntries } from '@/features/cv/entry';
import { entries as progressEntries } from '@/features/progress/entry';
import { entries as networkEntries } from '@/features/network/entry';
import { entries as settingsEntries } from '@/features/settings/entry';
import { useNotificationCount } from '@/features/network/notifications';

type Entry = { route: string; icon: string; label: { bg: string; en: string } };

/** Order of the rows in the Profile hub. Features register their screens in their own entry.ts. */
const ENTRIES: readonly Entry[] = [
  ...progressEntries,
  ...cvEntries,
  ...networkEntries,
  ...settingsEntries,
];

export function HubMenu() {
  const { language } = useApp();
  const notifications = useNotificationCount();
  return (
    <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
      {ENTRIES.map((entry, index) => {
        const label = entry.label[language];
        const badge = entry.route === '/notifications' ? notifications : 0;
        return (
          <Pressable
            key={entry.route}
            accessibilityRole="link"
            accessibilityLabel={badge > 0 ? `${label}, ${badge}` : label}
            onPress={() => router.push(entry.route as Href)}
            style={({ pressed }) => ({
              ...styles.row,
              minHeight: 56,
              paddingVertical: 8,
              paddingHorizontal: 16,
              borderTopWidth: index === 0 ? 0 : 1,
              borderTopColor: theme.border,
              backgroundColor: pressed ? theme.background : theme.card,
            })}
          >
            <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
              backgroundColor: theme.lavender }}>
              <Ionicons name={entry.icon} size={20} color={theme.violet} />
            </View>
            <Text style={{ ...styles.bold, flex: 1 }}>{label}</Text>
            {badge > 0 && (
              <View style={{ minWidth: 22, minHeight: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center',
                justifyContent: 'center', backgroundColor: theme.brand }}>
                <Text style={{ color: '#ffffff', fontFamily: 'Onest_700Bold', fontSize: 12 }}>
                  {badge > 99 ? '99+' : badge}
                </Text>
              </View>
            )}
            <Ionicons name="chevron-forward" size={18} color={theme.muted} />
          </Pressable>
        );
      })}
    </Card>
  );
}
