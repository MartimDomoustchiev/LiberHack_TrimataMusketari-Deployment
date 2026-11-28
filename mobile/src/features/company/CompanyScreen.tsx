import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Action, Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { callAction, type BridgeResponse, type MobileAction } from '@/lib/bridge';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { listingMeta } from '@/features/internships/format';
import { useFocusedRead } from '@/features/internships/hooks';
import { strings as internshipStrings } from '@/features/internships/strings';
import { Logo } from '@/features/internships/ui';
import { DeleteControl, LoadFailure, Loading, Notice, Page, TextButton } from '@/features/progress/ui';
import { loadCompany } from './data';
import { listingState, outcomeFromRedirect } from './model';
import { consumeCarried } from './carry';
import { strings } from './strings';

/** "My company": the person's own listings (website: src/app/company/page.tsx). */
export default function CompanyScreen() {
  const { session, language, data: app, refresh } = useApp();
  const s = useFeatureStrings(strings);
  const i = useFeatureStrings(internshipStrings);
  const userId = session?.user.id ?? '';
  const read = useFocusedRead(useCallback(() => loadCompany(userId), [userId]));
  const [feedback, setFeedback] = useState<{ error: boolean; text: string } | null>(null);
  const busy = useRef(false);
  const [working, setWorking] = useState(false);

  // a message from the form screen that just closed ("Listing published.")
  useFocusEffect(useCallback(() => {
    const key = consumeCarried();
    if (key === 'published' || key === 'saved') setFeedback({ error: false, text: s[key] });
  }, [s]));
  const shown = feedback;

  const outcomeText = (res: BridgeResponse): { error: boolean; text: string } => {
    if (res.kind === 'redirect') {
      const outcome = outcomeFromRedirect(res.path);
      if (outcome?.kind === 'notice') {
        const text = ({ closed: s.closedOk, reopened: s.reopened, deleted: s.deleted, saved: s.saved, published: s.published } as Record<string, string>)[outcome.key];
        if (text) return { error: false, text };
      }
      if (outcome?.kind === 'error') return { error: true, text: outcome.key === 'limit' ? s.errLimit : s.errGeneric };
    }
    return { error: true, text: res.kind === 'error' ? res.message : s.errGeneric };
  };

  async function run(action: MobileAction, fields: Record<string, string>): Promise<boolean> {
    if (busy.current) return false;
    busy.current = true;
    setWorking(true);
    setFeedback(null);
    try {
      const res = await callAction(action, fields, language);
      if (res.kind === 'unauthorized') return false;
      const result = outcomeText(res);
      setFeedback(result);
      await read.reload();
      void refresh();
      return !result.error;
    } finally {
      busy.current = false;
      setWorking(false);
    }
  }

  const company = app?.profile.company_name?.trim() ?? '';
  const data = read.data;
  return <Page refreshing={false} onRefresh={() => void read.reload()}>
    <Stack.Screen options={{ title: s.title }} />
    <Card style={{ gap: 10 }}>
      <Text accessibilityRole="header" style={styles.title}>{company || s.title}</Text>
      <Text style={styles.muted}>{s.sub}</Text>
      <Action label={s.postListing} onPress={() => router.push('/company/new')} />
      <Action secondary label={s.companySettings} onPress={() => router.push('/company/settings')} />
    </Card>
    {shown && <Notice text={shown.text} tone={shown.error ? 'error' : 'success'} />}
    {read.error && !data && <LoadFailure retry={() => void read.reload()} />}
    {!data && !read.error && <Loading />}
    {data && data.listings.length === 0 && <Card style={{ gap: 6 }}>
      <Text style={styles.bold}>{s.emptyTitle}</Text>
      <Text style={styles.muted}>{s.emptyBody}</Text>
    </Card>}
    {data?.listings.map(l => {
      const state = listingState(l);
      const live = state === 'open';
      const talking = data.talking.get(l.id) ?? 0;
      return <Card key={l.id} style={{ gap: 10 }}>
        <View style={[styles.row, { alignItems: 'flex-start', gap: 12 }]}>
          <Logo name={l.company} size={44} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.bold, { fontSize: 16 }]}>{l.title}</Text>
            <Text style={styles.muted}>{[i.kindOne[l.kind], listingMeta(l, i, language)].filter(Boolean).join(' · ')}</Text>
            <Text style={[styles.bold, { color: live ? theme.success : theme.muted }]}>{s[state]}</Text>
          </View>
        </View>
        <TextButton label={s.conversations(talking)} link onPress={() => router.push('/messages')} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <TextButton label={s.edit} icon="pencil" disabled={working}
            onPress={() => router.push({ pathname: '/company/[id]', params: { id: l.id } })} />
          {live && <TextButton label={s.view} icon="link" disabled={working}
            onPress={() => router.push({ pathname: '/internships/[id]', params: { id: l.id } })} />}
          <TextButton label={live ? s.close : s.reopen} disabled={working}
            onPress={() => void run('setListingStatus', { id: l.id, status: live ? 'closed' : 'open' })} />
          <DeleteControl title={l.title} disabled={working} onDelete={() => run('deleteListing', { id: l.id })} />
        </View>
      </Card>;
    })}
  </Page>;
}
