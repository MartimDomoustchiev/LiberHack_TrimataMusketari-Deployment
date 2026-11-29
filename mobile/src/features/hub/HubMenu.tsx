import { router, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { Card, styles } from '@/components';
import { Ionicons } from '@/components/icons';
import { useApp } from '@/lib/app-context';
import { theme } from '@/theme';
import { entries as cvEntries } from '@/features/cv/entry';
import { entries as progressEntries } from '@/features/progress/entry';
import { entries as learnEntries } from '@/features/learn/entry';
import { entries as networkEntries } from '@/features/network/entry';
import { entries as settingsEntries } from '@/features/settings/entry';
import { entries as companyEntries } from '@/features/company/entry';
import { entries as messagesEntries } from '@/features/messages/entry';
import { useUnreadCount } from '@/features/messages/unread';
import { useNotificationCount } from '@/features/network/notifications';

type Entry = { route: string; icon: string; label: { bg: string; en: string } };

/**
 * Order of the rows in the Profile hub. Features register their screens in their own entry.ts. Messages are only
 * about jobs (they also open from the Internships tab); "My company" shows only for a person who added a company.
 */
function menuEntries(hasCompany: boolean): readonly Entry[] {
  return [
    ...progressEntries,
    ...learnEntries,
    ...messagesEntries,
    ...(hasCompany ? companyEntries : []),
    ...networkEntries,
    ...cvEntries,
    ...settingsEntries,
  ];
}

/** The Profile tab's menu: every screen outside the four tabs, with unread badges. */
export function HubMenu() {
  const { language, data } = useApp();
  const notifications = useNotificationCount();
  const unreadMessages = useUnreadCount();
  const badges: Record<string, number> = { '/notifications': notifications, '/messages': unreadMessages };
  const ENTRIES = menuEntries(!!data?.profile.company_name?.trim());
  return (
    <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
      {ENTRIES.map((entry, index) => {
        const label = entry.label[language];
        const badge = badges[entry.route] ?? 0;
        return (
          <Pressable
            key={entry.route}
            accessibilityRole="link"
            accessibilityLabel={badge > 0 ? `${label}, ${badge}` : label}
            onPress={() => router.push(entry.route as Href)}
            style={({ pressed }) => ({
              ...styles.row,
              minHeight: 56,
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
