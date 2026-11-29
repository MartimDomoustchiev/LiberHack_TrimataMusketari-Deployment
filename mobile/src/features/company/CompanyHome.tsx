import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { Action, Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { callAction } from '@/lib/bridge';
import { useFeatureStrings } from '@/lib/feature-strings';
import { listingMeta } from '@/features/internships/format';
import { useFocusedRead } from '@/features/internships/hooks';
import { strings as internships } from '@/features/internships/strings';
import { Logo } from '@/features/internships/ui';
import { DeleteControl, LoadFailure, Loading, Notice, Page, TextButton } from '@/features/progress/ui';
import { theme } from '@/theme';
import { loadCompany, loadCompanyListings } from './data';
import { listingState, outcomeFromRedirect } from './model';
import { BackRow, Pill } from './shared';
import { type CompanyStrings, strings } from './strings';

type Feedback = { error: boolean; text: string };

function noticeText(s: CompanyStrings, key: string): string {
  const texts: Record<string, string> = {
    published: s.published, saved: s.savedListing, closed: s.closedOk, reopened: s.reopened, deleted: s.deleted,
  };
  return texts[key] ?? s.savedListing;
}

/** One company: its details, its listings and how many people wrote about each (website: src/app/companies/[id]/page.tsx). */
export default function CompanyHome() {
  const params = useLocalSearchParams<{ id: string; notice?: string }>();
  const companyId = String(params.id ?? '');
  const { language, refresh } = useApp();
  const s = useFeatureStrings(strings);
  const i = useFeatureStrings(internships);
  const read = useFocusedRead(useCallback(async () => {
    const company = await loadCompany(companyId);
    if (!company) return null;
    return { company, ...(await loadCompanyListings(companyId)) };
  }, [companyId]));
  const [feedback, setFeedback] = useState<Feedback | null>(
    params.notice ? { error: false, text: noticeText(s, String(params.notice)) } : null,
  );
  const [working, setWorking] = useState(false);

  async function run(action: 'setListingStatus' | 'deleteListing', fields: Record<string, string>) {
    if (working) return;
    setWorking(true);
    setFeedback(null);
    const res = await callAction(action, fields, language);
    setWorking(false);
    if (res.kind === 'redirect') {
      const outcome = outcomeFromRedirect(res.path);
      if (outcome?.kind === 'notice') setFeedback({ error: false, text: noticeText(s, outcome.key) });
      else setFeedback({ error: true, text: outcome?.key === 'limit' ? s.errLimit : s.errGeneric });
    } else if (res.kind === 'ok') {
      setFeedback({ error: false, text: s.savedListing });
    } else {
      setFeedback({ error: true, text: res.kind === 'error' ? res.message : s.errGeneric });
    }
    void read.reload();
    void refresh();
  }

  const data = read.data;
  return <Page refreshing={false} onRefresh={() => void read.reload()}>
    <Stack.Screen options={{ title: data?.company.name ?? s.title }} />
    {data === undefined && !read.error && <Loading />}
    {data === undefined && read.error && <LoadFailure retry={() => void read.reload()} />}
    {data === null && <Card style={{ gap: 10 }}>
      <Text style={styles.bold}>{s.notFound}</Text>
      <Action secondary label={s.back} onPress={() => router.replace('/companies')} />
    </Card>}
    {data && <>
      <BackRow label={s.back} to="/companies" />
      <Card style={{ gap: 8 }}>
        <Text style={styles.title}>{data.company.name}</Text>
        {!!data.company.about && <Text style={styles.text}>{data.company.about}</Text>}
        {!!data.company.website && <Text style={[styles.bold, { color: theme.brand }]}>{data.company.website}</Text>}
        <Action label={s.newListing} onPress={() => router.push({ pathname: '/companies/[id]/listing/new', params: { id: companyId } })} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <TextButton label={s.messages} onPress={() => router.push({ pathname: '/companies/[id]/messages', params: { id: companyId } })} />
          <TextButton label={s.settings} onPress={() => router.push({ pathname: '/companies/[id]/settings', params: { id: companyId } })} />
        </View>
      </Card>
      {feedback && <Notice text={feedback.text} tone={feedback.error ? 'error' : 'success'} />}
      {data.listings.length === 0 && <Card><Text style={styles.muted}>{s.noListings}</Text></Card>}
      {data.listings.map(l => {
        const state = listingState(l);
        const live = state === 'open';
        const label = state === 'open' ? s.open_ : state === 'expired' ? s.expired : s.closed;
        const talking = data.talking.get(l.id) ?? 0;
        return <Card key={l.id} style={{ gap: 8 }}>
          <View style={[styles.row, { alignItems: 'flex-start' }]}>
            <Logo name={data.company.name} size={44} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.bold, { fontSize: 16 }]}>{l.title}</Text>
              <Text style={styles.muted}>{[i.kindOne[l.kind], listingMeta(l, i, language)].filter(Boolean).join(' · ')}</Text>
              <Pill text={label} tone={live ? 'ok' : 'muted'} />
              {talking > 0 && <Text style={styles.muted}>{s.talking(talking)}</Text>}
            </View>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <TextButton label={s.edit} disabled={working}
              onPress={() => router.push({ pathname: '/companies/[id]/listing/[listingId]', params: { id: companyId, listingId: l.id } })} />
            {live && <TextButton label={s.viewOnBoard} link disabled={working}
              onPress={() => router.push({ pathname: '/internships/[id]', params: { id: l.id } })} />}
            <TextButton label={live ? s.close : s.reopen} disabled={working}
              onPress={() => void run('setListingStatus', { id: l.id, status: live ? 'closed' : 'open' })} />
            <DeleteControl title={l.title} disabled={working}
              onDelete={async () => { await run('deleteListing', { id: l.id }); return true; }} />
          </View>
        </Card>;
      })}
    </>}
  </Page>;
}
