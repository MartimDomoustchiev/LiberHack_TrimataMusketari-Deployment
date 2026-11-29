import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@/components/icons';
import { useApp } from '@/lib/app-context';
import { theme } from '@/theme';
import { useNotificationCount } from '@/features/network/notifications';

/** Bell in the Map header; the badge counts unseen notifications (requests, messages, application updates). */
export function NotificationBell() {
  const { language } = useApp();
  const count = useNotificationCount();
  const label = language === 'bg' ? 'Известия' : 'Notifications';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={count > 0 ? `${label}, ${count}` : label}
      onPress={() => router.push('/notifications')}
      style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
        backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border }}
    >
      <Ionicons name="notifications-outline" size={22} color={theme.ink} />
      {count > 0 && (
        <View style={{ position: 'absolute', top: 4, right: 4, minWidth: 18, minHeight: 18, borderRadius: 9,
          paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.brand }}>
          <Text style={{ color: '#ffffff', fontFamily: 'Onest_700Bold', fontSize: 11 }}>{count > 9 ? '9+' : count}</Text>
        </View>
      )}
    </Pressable>
  );
}
