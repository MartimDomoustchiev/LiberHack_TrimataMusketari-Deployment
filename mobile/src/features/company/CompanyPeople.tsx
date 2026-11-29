import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { Text } from 'react-native';
import { Action, Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { useFocusedRead } from '@/features/internships/hooks';
import { LoadFailure, Loading, Page } from '@/features/progress/ui';
import { loadCompanyPeople } from './data';
import { BackRow } from './shared';
import { strings } from './strings';

/** The people who wrote to the company, one row each (website: src/app/companies/[id]/messages/page.tsx). */
export default function CompanyPeople() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const companyId = String(id ?? '');
  const { session } = useApp();
  const s = useFeatureStrings(strings);
  const me = session?.user.id ?? '';
  const read = useFocusedRead(useCallback(() => loadCompanyPeople(companyId, me), [companyId, me]));
  const rows = read.data;
  return <Page refreshing={false} onRefresh={() => void read.reload()}>
    <Stack.Screen options={{ title: s.candidates }} />
    <BackRow label={s.back} to={`/companies/${companyId}`} />
    {rows === undefined && !read.error && <Loading />}
    {rows === undefined && read.error && <LoadFailure retry={() => void read.reload()} />}
    {rows?.length === 0 && <Card style={{ gap: 6 }}>
      <Text style={styles.bold}>{s.noCandidates}</Text>
      <Text style={styles.muted}>{s.noCandidatesBody}</Text>
    </Card>}
    {rows?.map(p => <Card key={p.id} style={{ gap: 6 }}>
      <Action secondary label={p.name}
        onPress={() => router.push({ pathname: '/companies/[id]/messages/[candidateId]', params: { id: companyId, candidateId: p.id } })} />
      <Text style={styles.muted} numberOfLines={2}>{p.latest.body}</Text>
    </Card>)}
  </Page>;
}
