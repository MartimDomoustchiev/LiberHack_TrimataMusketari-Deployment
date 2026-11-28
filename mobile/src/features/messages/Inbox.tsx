import { router, Stack } from 'expo-router';
import { useCallback } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { type Conversation, loadInbox } from './data';
import { inboxTime, isUnread, partnerIdentity } from './model';
import { Avatar, EmptyInbox, ReadStatus } from './parts';
import { strings } from './strings';
import { useFocusedRead } from './useFocusedRead';

function Row({ item, userId }: { item: Conversation; userId: string }) {
  const { language } = useApp();
  const s = useFeatureStrings(strings);
  const { name, company } = partnerIdentity(item.partner, userId, s);
  const unread = isUnread(item.message, userId);
  const preview = unread ? item.message.body : `${s.you}: ${item.message.body}`;
  const time = inboxTime(item.message.created_at, language);
  const about = item.listing ? s.about(item.listing.title) : null;
  const label = [name, company, about, time, preview, unread && s.latestFromThem].filter(Boolean).join(', ');
  return <Pressable accessibilityRole="link" accessibilityLabel={label}
    style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}
    onPress={() => router.push({ pathname: '/messages/[id]', params: { id: item.id, listing: item.listing?.id } })}>
    <Card style={local.row}>
      <Avatar name={name} />
      <View style={local.summary}>
        <View style={local.topLine}>
          <Text numberOfLines={1} style={[styles.bold, local.name]}>{name}</Text>
          <Text style={[styles.muted, unread && local.unreadTime]}>{time}</Text>
        </View>
        {company ? <Text numberOfLines={1} style={styles.muted}>{company}</Text> : null}
        {about ? <Text numberOfLines={1} style={[styles.muted, { color: theme.brand }]}>{about}</Text> : null}
        <View style={local.topLine}>
          <Text numberOfLines={1} style={[styles.muted, local.preview, unread && local.unreadPreview]}>
            {preview}
          </Text>
          {unread && <View style={local.dot} />}
        </View>
      </View>
    </Card>
  </Pressable>;
}

function Conversations({ userId }: { userId: string }) {
  const read = useCallback((signal: AbortSignal) => loadInbox(userId, signal), [userId]);
  const { data, failed, refresh } = useFocusedRead(read);
  if (!data) return <ReadStatus failed={failed} retry={() => void refresh()} />;
  return <FlatList data={data} keyExtractor={item => item.id} contentContainerStyle={local.list}
    ListHeaderComponent={failed ? <ReadStatus failed retry={() => void refresh()} /> : undefined}
    ListEmptyComponent={failed ? undefined : <EmptyInbox />}
    renderItem={({ item }) => <Row item={item} userId={userId} />} />;
}

export default function Inbox() {
  const { session } = useApp();
  const s = useFeatureStrings(strings);
  return <SafeAreaView edges={['bottom', 'left', 'right']} style={local.screen}>
    <Stack.Screen options={{ title: s.title }} />
    {session && <Conversations key={session.user.id} userId={session.user.id} />}
  </SafeAreaView>;
}

const local = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background },
  list: { padding: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  summary: { flex: 1, gap: 2 },
  topLine: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { flex: 1 },
  preview: { flex: 1, fontSize: 14 },
  unreadPreview: { color: theme.ink },
  unreadTime: { color: theme.brand },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.orange },
});
