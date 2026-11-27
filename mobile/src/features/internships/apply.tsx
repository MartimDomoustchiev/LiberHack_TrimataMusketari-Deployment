import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Action, Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { callAction, type BridgeResponse } from '@/lib/bridge';
import { useFeatureStrings } from '@/lib/feature-strings';
import { openWeb } from '@/lib/ui';
import { theme } from '@/theme';
import { loadApply } from './data';
import { listingMeta } from './format';
import { useActionLock, useFocusedRead } from './hooks';
import { Glyph } from './icons';
import { isLive, isSentRedirect, letterLength, MAX_LETTER } from './listings';
import { strings } from './strings';
import { Logo, Notice, ReadState, Sheet, TextLink, tones, ui } from './ui';

type Confirm = { kind: 'before' } | { kind: 'after'; draft: string };

/** Apply to a listing (website: src/app/internships/[id]/apply/page.tsx + components/apply-form.tsx). */
export default function Apply() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, language, refresh } = useApp();
  const s = useFeatureStrings(strings);
  const userId = session?.user.id ?? '';
  const read = useFocusedRead(useCallback(() => loadApply(String(id), userId), [id, userId]));
  const action = useActionLock();
  const [letter, setLetter] = useState('');
  const latest = useRef('');
  const [drafting, setDrafting] = useState(false);
  const [sending, setSending] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>();
  const [aiNote, setAiNote] = useState<{ message: string; error?: boolean }>();
  const [formError, setFormError] = useState<string>();
  const [sent, setSent] = useState(false);

  const failure = (res: BridgeResponse) => (res.kind === 'error' ? res.message : s.unreachable);
  function edit(value: string) {
    latest.current = value;
    setLetter(value);
  }
  function draft() {
    setConfirm(undefined);
    // the AI draft never overwrites what the person typed: changes while it runs are kept unless they agree
    void action.run(async current => {
      const before = latest.current;
      setDrafting(true);
      setAiNote(undefined);
      const res = await callAction('draftCoverLetter', { listing_id: String(id) }, language);
      setDrafting(false);
      if (!current()) return;
      if (res.kind !== 'ok' || !res.text) {
        setAiNote({ error: true, message: failure(res) });
      } else if (latest.current !== before && latest.current.trim()) {
        setConfirm({ kind: 'after', draft: res.text });
      } else {
        edit(res.text);
        setAiNote({ message: s.aiDrafted });
      }
    });
  }
  function askForDraft() {
    if (latest.current.trim()) setConfirm({ kind: 'before' });
    else draft();
  }
  function submit() {
    void action.run(async current => {
      setFormError(undefined);
      setSending(true);
      const res = await callAction('applyToListing', { listing_id: String(id), cover_letter: letter }, language);
      setSending(false);
      const ok = res.kind === 'ok' || (res.kind === 'redirect' && isSentRedirect(res.path));
      if (ok) void refresh();
      if (!current()) return;
      if (!ok) {
        setFormError(failure(res));
        return;
      }
      setSent(true);
      setTimeout(() => router.replace({ pathname: '/internships/applications', params: { notice: 'sent' } }), 900);
    });
  }

  if (read.data === undefined && !sent) return <ReadState error={read.error} retry={() => void read.reload()} />;
  const title = <Stack.Screen options={{ title: s.applyTitle }} />;
  if (sent) {
    return <View style={[styles.screen, { justifyContent: 'center' }]}>{title}
      <Card style={{ alignItems: 'center', backgroundColor: theme.successBg, borderColor: theme.successBg,
        paddingVertical: 32 }}>
        <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: theme.success,
          alignItems: 'center', justifyContent: 'center' }}><Glyph name="check" size={32} color="#fff" /></View>
        <Text accessibilityRole="alert" style={[styles.title, { textAlign: 'center' }]}>{s.sentTitle}</Text>
        <Text style={[styles.text, { textAlign: 'center', color: theme.success }]}>{s.sentNotice}</Text>
      </Card>
    </View>;
  }
  const data = read.data;
  if (!data) {
    return <View style={styles.screen}>{title}
      <Card><Text style={styles.bold}>{s.notFound}</Text>
        <Action secondary label={s.backToBoard} onPress={() => router.navigate('/internships')} /></Card>
    </View>;
  }
  const { listing, cv, me } = data;
  if (data.applied) return <Redirect href="/internships/applications" />;
  if (!isLive(listing)) return <Redirect href={{ pathname: '/internships/[id]', params: { id: listing.id } }} />;

  const length = letterLength(letter);
  const over = length > MAX_LETTER;
  const near = !over && length >= MAX_LETTER * 0.95;
  const counterColor = over ? theme.danger : near ? tones.sun.fg : theme.muted;

  return <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.background }}
    behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
    {title}
    <ScrollView contentContainerStyle={[styles.screen, { paddingBottom: 32 }]} keyboardShouldPersistTaps="handled">
      <View style={[styles.row, { alignItems: 'flex-start', gap: 14 }]}>
        <Logo name={listing.company} size={56} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text accessibilityRole="header" style={[styles.title, { fontSize: 20 }]}>{listing.title}</Text>
          <Text style={styles.bold}>{listing.company}</Text>
          <Text style={styles.muted}>{listingMeta(listing, s, language)}</Text>
        </View>
      </View>
      <Text style={[styles.text, { lineHeight: 21 }]}>{s.applySub}</Text>

      <Card style={{ gap: 14 }}>
        <Text style={ui.label}>{s.whatTheySee}</Text>
        <View style={[styles.row, { alignItems: 'flex-start' }]}>
          <Dot ok />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.bold}>{s.yourProfile}</Text>
            <Text style={styles.muted} numberOfLines={2}>
              {[me.full_name, me.headline].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>
        <View style={[styles.row, { alignItems: 'flex-start' }]}>
          <Dot ok={!!cv} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.bold}>{s.yourCv}</Text>
            {cv ? <>
              <Text style={styles.muted}>{s.cvSnapshot}</Text>
              {!!cv.summary && <Text style={[styles.muted, { fontStyle: 'italic' }]} numberOfLines={2}>
                {String(cv.summary).slice(0, 90)}
              </Text>}
            </> : <>
              <Text style={styles.muted}>{s.noCv}</Text>
              <TextLink label={s.makeCv} onPress={() => void openWeb('/cv')} />
            </>}
          </View>
        </View>
      </Card>

      <Card style={{ gap: 12 }}>
        <Text style={styles.title}>{s.coverLetter}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={drafting ? s.aiDrafting
          : letter.trim() ? s.aiReplace : s.aiDraft} accessibilityState={{ busy: drafting, disabled: action.busy }}
          disabled={action.busy} onPress={askForDraft} style={{
            minHeight: 44, borderRadius: 999, paddingHorizontal: 16, alignSelf: 'flex-start',
            flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: tones.lagoon.bg,
            opacity: action.busy && !drafting ? 0.6 : 1,
          }}>
          {drafting ? <ActivityIndicator size="small" color={tones.lagoon.fg} />
            : <Glyph name="sparkles" size={17} color={tones.lagoon.fg} />}
          <Text style={[ui.small, { color: tones.lagoon.fg, fontFamily: 'Onest_700Bold' }]}>
            {letter.trim() ? s.aiReplace : s.aiDraft}
          </Text>
        </Pressable>
        {drafting && <Text accessibilityLiveRegion="polite" style={[styles.muted, { color: tones.lagoon.fg }]}>
          {s.aiDrafting}
        </Text>}
        <TextInput multiline textAlignVertical="top" value={letter} onChangeText={edit}
          accessibilityLabel={s.coverLetter} placeholder={s.coverPh}
          placeholderTextColor={theme.muted} editable={!sending}
          style={[ui.input, { minHeight: 200, lineHeight: 22, borderColor: over ? theme.danger : theme.border }]} />
        <View style={[styles.row, { justifyContent: 'space-between', alignItems: 'flex-start' }]}>
          <Text style={[styles.muted, { flex: 1 }]}>{s.coverHint}</Text>
          <Text accessibilityLabel={s.characters(length, MAX_LETTER)} style={[styles.muted, {
            color: counterColor, fontFamily: over || near ? 'Onest_700Bold' : 'Onest_400Regular',
            fontVariant: ['tabular-nums'],
          }]}>{length}/{MAX_LETTER}</Text>
        </View>
        {over && <Notice error message={s.coverTooLong(length - MAX_LETTER)} />}
        {aiNote && (aiNote.error
          ? <Notice error message={aiNote.message} />
          : <View accessibilityLiveRegion="polite" style={{ backgroundColor: tones.lagoon.bg, borderRadius: 12,
            padding: 12 }}><Text style={[ui.small, { color: tones.lagoon.fg }]}>{aiNote.message}</Text></View>)}
        {formError && <Notice error message={formError} />}
        <Action label={sending ? s.sending : s.send} disabled={action.busy || over} onPress={submit} />
      </Card>
    </ScrollView>

    {confirm && <Sheet title={confirm.kind === 'before' ? s.replaceTitle : s.replaceAfterTitle}
      body={confirm.kind === 'before' ? s.replaceBody : s.replaceAfterBody}
      onClose={() => setConfirm(undefined)}
      footer={<View style={{ gap: 4 }}>
        <Action label={s.replaceConfirm} onPress={() => {
          if (confirm.kind === 'before') {
            draft();
            return;
          }
          edit(confirm.draft);
          setConfirm(undefined);
          setAiNote({ message: s.aiDrafted });
        }} />
        <Action secondary label={s.keepMine} onPress={() => setConfirm(undefined)} />
      </View>} />}
  </KeyboardAvoidingView>;
}

function Dot({ ok }: { ok: boolean }) {
  const tone = ok ? tones.success : tones.sun;
  return <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: tone.bg,
    alignItems: 'center', justifyContent: 'center' }}>
    <Glyph name={ok ? 'check' : 'clipboard'} size={17} color={tone.fg} />
  </View>;
}
