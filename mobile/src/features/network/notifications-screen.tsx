import { router, Stack, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';
import { Card, Screen, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { openWeb } from '@/lib/ui';
import { theme } from '@/theme';
import { NetIcon, type NetIconName } from './icons';
import { notificationText, relativeDay, type NotificationItem } from './notification-items';
import { loadNotifications, markNotificationsSeen } from './notifications';
import { strings } from './strings';
import { CenteredState, Notice } from './ui';
import { useResource } from './use-resource';

const ICONS: Record<NotificationItem['kind'], NetIconName> = {
  messages: 'chat', connection: 'person-add', application: 'clipboard',
};

/**
 * The website's bell as a screen. Opening it counts as opening the bell: everything loaded is marked
 * seen, while this visit still highlights what was new (the website does the same until it closes).
 */
export default function NotificationsScreen() {
  const labels = useFeatureStrings(strings);
  const { session } = useApp();
  const viewer = session?.user.id ?? '';
  const [openError, setOpenError] = useState(false);

  const load = useCallback(async () => {
    const opened = Date.now();
    const result = await loadNotifications(viewer, opened);
    await markNotificationsSeen(opened);
    return { ...result, now: opened };
  }, [viewer]);
  const resource = useResource(load);
  const data = resource.value;
  const N = labels.notifications;

  const title = <Stack.Screen options={{ title: N.title }} />;
  if (!data) {
    return <>{title}{resource.loading
      ? <CenteredState loading text={labels.loading} />
      : <CenteredState text={labels.loadError} actionLabel={labels.retry}
        onAction={() => void resource.reload()} />}
    </>;
  }

  async function follow(item: NotificationItem) {
    setOpenError(false);
    if ('app' in item.target) {
      router.push(item.target.app as Href);
      return;
    }
    try {
      await openWeb(item.target.web);
    } catch {
      setOpenError(true);
    }
  }

  const textLabels = { ...N, anonymous: labels.anonymous, someone: labels.someone };
  return <Screen refreshControl={<RefreshControl refreshing={resource.refreshing}
    onRefresh={() => void resource.refresh()} tintColor={theme.brand} />}>
    {title}
    {resource.error ? <Notice tone="error" text={labels.staleError} /> : null}
    {openError ? <Notice tone="error" text={labels.linkError} /> : null}
    {data.items.length === 0
      ? <Card style={{ alignItems: 'center', paddingVertical: 32 }}>
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: theme.lavender,
          alignItems: 'center', justifyContent: 'center' }}>
          <NetIcon name="bell" size={26} color={theme.violet} />
        </View>
        <Text style={{ ...styles.text, textAlign: 'center' }}>{N.none}</Text>
      </Card>
      : <Card style={{ padding: 6, gap: 2 }}>
        {data.items.map(item => {
          const text = notificationText(item, textLabels);
          const when = relativeDay(item.at, data.now, N);
          const web = 'web' in item.target;
          const hint = [item.unread ? N.newLabel : '', when, web ? labels.opensWebsite : ''].filter(Boolean);
          return <Pressable key={item.id} accessibilityRole="link"
            accessibilityLabel={`${text}. ${hint.join('. ')}`}
            onPress={() => void follow(item)}
            style={({ pressed }) => ({ flexDirection: 'row', gap: 12, alignItems: 'flex-start', padding: 10,
              minHeight: 56, borderRadius: 14, backgroundColor: pressed ? theme.background : 'transparent' })}>
            <View style={{ width: 36, height: 36, borderRadius: 18,
              alignItems: 'center', justifyContent: 'center',
              backgroundColor: item.unread ? theme.softOrange : theme.background }}>
              <NetIcon name={ICONS[item.kind]} size={17} color={item.unread ? theme.brand : theme.muted} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ fontFamily: item.unread ? 'Onest_700Bold' : 'Onest_400Regular', fontSize: 15,
                lineHeight: 21, color: item.unread ? theme.ink : theme.text }}>{text}</Text>
              <Text style={{ ...styles.muted, fontSize: 12 }}>
                {web ? `${when} · ${labels.opensWebsite}` : when}
              </Text>
            </View>
            {item.unread
              ? <View style={{ width: 9, height: 9, borderRadius: 5, marginTop: 6,
                backgroundColor: theme.orange }} />
              : null}
          </Pressable>;
        })}
      </Card>}
  </Screen>;
}
