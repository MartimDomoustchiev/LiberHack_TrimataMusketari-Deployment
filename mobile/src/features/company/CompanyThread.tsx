import { Stack } from 'expo-router';
import { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { Action, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { callAction } from '@/lib/bridge';
import { useFeatureStrings } from '@/lib/feature-strings';
import type { Language } from '@/lib/i18n';
import { useFocusedRead } from '@/features/internships/hooks';
import { bodyLimit, canSend, messageTime, type Message } from '@/features/messages/model';
import { LoadFailure, Loading, Notice, Page } from '@/features/progress/ui';
import { theme } from '@/theme';
import { loadCompany, loadCompanyThread, loadListingCompanyName } from './data';
import { BackRow } from './shared';
import { strings } from './strings';

function Bubble({ message, mine, language }: { message: Message; mine: boolean; language: Language }) {
  return <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%', borderRadius: 16, padding: 12, gap: 4,
    backgroundColor: mine ? theme.brand : '#fff', borderWidth: mine ? 0 : 1, borderColor: theme.border }}>
    <Text selectable style={{ fontFamily: 'Onest_400Regular', fontSize: 15, lineHeight: 21, color: mine ? '#fff' : theme.ink }}>
      {message.body}
    </Text>
    <Text style={{ fontFamily: 'Onest_400Regular', fontSize: 11, color: mine ? '#fff' : theme.muted }}>
      {messageTime(message.created_at, language)}
    </Text>
  </View>;
}

/**
 * One conversation with a company (website: src/components/company-thread.tsx). An owner passes the candidate's id;
 * a candidate's screen passes only the company. The reply goes to the owner who wrote last, as on the website.
 */
export function CompanyThread({ companyId, candidateId }: { companyId: string; candidateId?: string }) {
  const { session, language, refresh } = useApp();
  const s = useFeatureStrings(strings);
  const me = session?.user.id ?? '';
  const owner = candidateId !== undefined;
  const person = candidateId ?? me;
  const read = useFocusedRead(useCallback(async () => {
    const messages = await loadCompanyThread(companyId, person);
    const listingId = [...messages].reverse().find(m => m.listing_id)?.listing_id ?? null;
    let title = '';
    if (owner) title = (await loadCompany(companyId))?.name ?? '';
    else if (listingId) title = (await loadListingCompanyName(listingId)) ?? '';
    const fromOwner = [...messages].reverse().find(m => m.sender_id !== me);
    const recipient = owner ? person : (fromOwner?.sender_id ?? messages[messages.length - 1]?.recipient_id ?? null);
    return { messages, listingId, title, recipient };
  }, [companyId, person, owner, me]));
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const data = read.data;
  if (data === undefined) {
    return <Page>{read.error ? <LoadFailure retry={() => void read.reload()} /> : <Loading />}</Page>;
  }

  async function send() {
    if (!data?.recipient || !canSend(text) || sending) return;
    setSending(true);
    setError('');
    const fields: Record<string, string> = { recipient_id: data.recipient, company_id: companyId, body: text.trim() };
    if (data.listingId) fields.listing_id = data.listingId;
    const res = await callAction('sendMessage', fields, language);
    setSending(false);
    if (res.kind === 'error') {
      setError(res.message);
      return;
    }
    if (res.kind === 'unauthorized') {
      setError(s.errGeneric);
      return;
    }
    setText('');
    void refresh();
    void read.reload();
  }

  return <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.background }}
    behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
    <Stack.Screen options={{ title: data.title || s.thread }} />
    <ScrollView contentContainerStyle={[styles.screen, { paddingBottom: 16 }]} keyboardShouldPersistTaps="handled">
      {owner && <BackRow label={s.candidates} to={`/companies/${companyId}/messages`} />}
      {data.messages.length === 0 && <Text style={styles.muted}>{s.threadEmpty}</Text>}
      {data.messages.map(m => <Bubble key={m.id} message={m} mine={m.sender_id === me} language={language} />)}
    </ScrollView>
    <View style={{ padding: 12, gap: 8, borderTopWidth: 1, borderColor: theme.border, backgroundColor: theme.background }}>
      {!!error && <Notice text={error} tone="error" />}
      <TextInput multiline value={text} onChangeText={setText} maxLength={bodyLimit} editable={!sending}
        placeholder={s.reply} placeholderTextColor={theme.muted} accessibilityLabel={s.reply}
        style={{ minHeight: 44, maxHeight: 140, borderWidth: 1, borderColor: theme.border, borderRadius: 14, padding: 12,
          fontFamily: 'Onest_400Regular', fontSize: 15, color: theme.ink, backgroundColor: '#fff' }} />
      <Action label={sending ? s.sending : s.send} disabled={sending || !canSend(text) || !data.recipient}
        onPress={() => void send()} />
    </View>
  </KeyboardAvoidingView>;
}
