import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Action, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { callAction } from '@/lib/bridge';
import { useFeatureStrings } from '@/lib/feature-strings';
import { openWeb, webUrl } from '@/lib/ui';
import { theme } from '@/theme';
import { loadThread, type Thread } from './data';
import {
  bodyLimit, canCompose, canSend, isPending, messageFields, partnerIdentity, pendingMessage, threadRows, withPending,
  type PendingMessage, type ThreadRow,
} from './model';
import { Avatar, fieldStyle, Icon, ReadStatus, Sheet, SheetRow } from './parts';
import { ReportSheet } from './Report';
import { type MessageStrings, strings } from './strings';
import { useFocusedRead } from './useFocusedRead';

function Bubble({ row, mine, author }: { row: ThreadRow; mine: boolean; author: string }) {
  const pending = isPending(row.message);
  const s = useFeatureStrings(strings);
  const time = pending ? s.sending : row.time;
  return <View>
    {row.separator && <View style={local.separator}>
      <Text accessibilityRole="header" style={[styles.muted, local.separatorText]}>{row.separator}</Text>
    </View>}
    <View accessible accessibilityLabel={`${author}: ${row.message.body}, ${time}`}
      style={[local.bubble, mine ? local.mine : local.theirs, pending && { opacity: 0.65 }]}>
      <Text selectable style={[styles.text, mine && { color: '#fff' }]}>{row.message.body}</Text>
      <Text style={[local.time, mine ? local.mineTime : null]}>{time}</Text>
    </View>
  </View>;
}

function Composer({ value, onChange, onSend, sending, error, s }: {
  value: string; onChange: (text: string) => void; onSend: () => void; sending: boolean;
  error: string | null; s: MessageStrings;
}) {
  const insets = useSafeAreaInsets();
  const ready = canSend(value) && !sending;
  return <View style={[local.composer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
    {error && <Text accessibilityRole="alert" style={[fieldStyle.error, local.composerError]}>{error}</Text>}
    <View style={local.composerRow}>
      <TextInput value={value} onChangeText={onChange} multiline maxLength={bodyLimit}
        accessibilityLabel={s.replyLabel} placeholder={s.reply} placeholderTextColor={theme.muted}
        style={[fieldStyle.input, local.composerInput]} textAlignVertical="center"
        numberOfLines={Platform.OS === 'web' ? 1 : undefined} />
      <Pressable accessibilityRole="button" accessibilityLabel={sending ? s.sending : s.send}
        accessibilityState={{ disabled: !ready, busy: sending }} disabled={!ready} onPress={onSend}
        style={({ pressed }) => [local.send, !ready && local.sendDisabled, pressed && { opacity: 0.8 }]}>
        <Icon name="send" color="#fff" size={22} />
      </Pressable>
    </View>
  </View>;
}

function HeaderTitle({ name, company, photo }: {
  name: string; company: string | null; photo: string | null;
}) {
  const label = company ? `${name}, ${company}` : name;
  return <View accessible accessibilityRole="header" accessibilityLabel={label}
    style={local.headerTitle}>
    <Avatar name={name} photo={photo} size={36} />
    <View style={{ flexShrink: 1 }}>
      <Text numberOfLines={1} style={[styles.bold, { fontFamily: 'Onest_700Bold' }]}>{name}</Text>
      {company ? <Text numberOfLines={1} style={[styles.muted, { fontSize: 12 }]}>{company}</Text> : null}
    </View>
  </View>;
}

function Conversation({ userId, partnerId, listingId }: { userId: string; partnerId: string; listingId?: string }) {
  const { language } = useApp();
  const s = useFeatureStrings(strings);
  const headerHeight = useHeaderHeight();
  const list = useRef<FlatList<ThreadRow>>(null);
  const paused = useRef(false);
  const read = useCallback(
    (signal: AbortSignal) => loadThread(userId, partnerId, signal, listingId),
    [userId, partnerId, listingId],
  );
  const { data, setData, failed, refresh, cancel } = useFocusedRead<Thread | null>(read, paused);
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sheet, setSheet] = useState<'none' | 'menu' | 'report'>('none');

  const rows = useMemo(
    () => (data ? threadRows(withPending(data.messages, pending), language) : []),
    [data, pending, language],
  );
  const identity = data ? partnerIdentity(data.partner, userId, s) : null;
  // after you send, jump to the newest message once the new rows are on screen
  const jumpToNewest = useRef(false);
  useEffect(() => {
    if (!jumpToNewest.current) return;
    jumpToNewest.current = false;
    const frame = requestAnimationFrame(() => list.current?.scrollToOffset({ offset: 0, animated: true }));
    return () => cancelAnimationFrame(frame);
  }, [rows]);

  async function send() {
    if (sending || !data || !canSend(draft)) return;
    const fields = messageFields(partnerId, draft, listingId);
    const temp = pendingMessage(userId, partnerId, fields.body);
    // hold polling so an older read can't land on top of the optimistic bubble
    paused.current = true;
    cancel();
    setSending(true);
    setError(null);
    setDraft('');
    setPending(list => [...list, temp]);
    jumpToNewest.current = true;
    const result = await callAction('sendMessage', fields, language);
    const drop = (items: PendingMessage[]) => items.filter(message => message.id !== temp.id);
    if (result.kind === 'ok') {
      try {
        const fresh = await loadThread(userId, partnerId, new AbortController().signal, listingId);
        if (fresh) setData(fresh);
      } catch {
        // it was sent; show it as sent until the next poll brings the server's copy
        const { pending: _, ...sent } = temp;
        setData(current => (current ? { ...current, messages: [...current.messages, sent] } : current));
      }
      setPending(drop);
    } else {
      // roll back: remove the bubble and give the text back unless a new one was started
      setPending(drop);
      setDraft(current => (current.trim() ? current : fields.body));
      if (result.kind === 'error') setError(result.message);
      else if (result.kind === 'redirect') setError(s.actionFailed);
    }
    setSending(false);
    paused.current = false;
    jumpToNewest.current = result.kind === 'ok';
  }

  if (data === undefined) {
    return <>
      <Stack.Screen options={{ title: s.conversation }} />
      <ReadStatus failed={failed} retry={() => void refresh()} />
    </>;
  }
  if (data === null || !identity) {
    return <View style={local.missing}>
      <Stack.Screen options={{ title: s.conversation }} />
      <Text style={[styles.title, { textAlign: 'center' }]}>{s.missing}</Text>
      <Action label={s.back} secondary onPress={() => router.replace('/messages')} />
    </View>;
  }

  const options = () => <Pressable accessibilityRole="button" accessibilityLabel={s.options}
    onPress={() => setSheet('menu')} hitSlop={4} style={local.headerButton}>
    <Icon name="more" color={theme.brand} />
  </Pressable>;

  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'web' ? undefined : 'padding'}
    keyboardVerticalOffset={headerHeight}>
    <Stack.Screen options={{
      title: identity.title,
      headerTitle: () => <HeaderTitle name={identity.name} company={identity.company}
        photo={identity.photo} />,
      headerRight: options,
    }} />
    {failed && <Text accessibilityRole="alert" style={[styles.muted, local.banner]}>{s.loadError}</Text>}
    {rows.length === 0
      ? <View style={local.empty}>
          <Text style={[styles.muted, { textAlign: 'center' }]}>{s.threadEmpty}</Text>
        </View>
      : <FlatList ref={list} inverted data={rows} keyExtractor={row => row.message.id}
          accessibilityLabel={s.conversation} contentContainerStyle={local.thread}
          keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive"
          renderItem={({ item }) => {
            const mine = item.message.sender_id === userId;
            return <Bubble row={item} mine={mine} author={mine ? s.you : identity.name} />;
          }} />}
    {canCompose(userId, partnerId, data.messages.length, listingId) &&
      <Composer value={draft} onChange={setDraft} onSend={() => void send()} sending={sending}
        error={error} s={s} />}

    <Sheet visible={sheet === 'menu'} onClose={() => setSheet('none')}>
      <Text accessibilityRole="header" style={styles.title}>{identity.title}</Text>
      {webUrl ? <SheetRow icon="open" label={s.profile} onPress={() => {
        setSheet('none');
        void openWeb(`/profile/${partnerId}`);
      }} /> : null}
      <SheetRow icon="flag" label={s.report} color={theme.danger} onPress={() => setSheet('report')} />
      <Action label={s.cancel} secondary onPress={() => setSheet('none')} />
    </Sheet>
    <ReportSheet visible={sheet === 'report'} reportedId={partnerId} onClose={() => setSheet('none')} />
  </KeyboardAvoidingView>;
}

export default function ThreadScreen() {
  const { id, listing } = useLocalSearchParams<{ id: string; listing?: string }>();
  const { session } = useApp();
  const partnerId = typeof id === 'string' ? id : '';
  // opened from a listing ("Write to the employer"): the message says which listing it is about
  const listingId = typeof listing === 'string' ? listing : undefined;
  return <View style={local.screen}>
    {session && <Conversation key={`${session.user.id}:${partnerId}`} userId={session.user.id}
      partnerId={partnerId} listingId={listingId} />}
  </View>;
}

const local = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background },
  thread: { paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  bubble: {
    maxWidth: '80%', paddingHorizontal: 14, paddingTop: 10, paddingBottom: 7, borderRadius: 20,
    shadowColor: theme.ink, shadowOpacity: 0.04, shadowRadius: 6, shadowOffset: { width: 0, height: 2 },
  },
  mine: { alignSelf: 'flex-end', backgroundColor: theme.brand, borderBottomRightRadius: 6 },
  theirs: {
    alignSelf: 'flex-start', backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border,
    borderBottomLeftRadius: 6,
  },
  time: { ...styles.muted, fontSize: 11, marginTop: 3 },
  mineTime: { color: '#ffffffcc', textAlign: 'right' },
  separator: { alignItems: 'center', marginVertical: 10 },
  separatorText: {
    fontSize: 12, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12,
    backgroundColor: theme.cream, overflow: 'hidden',
  },
  composer: {
    paddingHorizontal: 12, paddingTop: 10, gap: 8, backgroundColor: theme.card,
    borderTopWidth: 1, borderColor: theme.border,
  },
  composerError: { paddingHorizontal: 4 },
  composerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  composerInput: { flex: 1, maxHeight: 120 },
  send: {
    width: 46, height: 46, borderRadius: 23, backgroundColor: theme.brand,
    alignItems: 'center', justifyContent: 'center',
  },
  sendDisabled: { opacity: 0.4 },
  headerTitle: { flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: 250 },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  banner: { textAlign: 'center', paddingVertical: 6, backgroundColor: theme.dangerBg, color: theme.danger },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
});
