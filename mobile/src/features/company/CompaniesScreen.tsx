import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { Action, Card, styles } from '@/components';
import { useFeatureStrings } from '@/lib/feature-strings';
import { Loading, LoadFailure, Page } from '@/features/progress/ui';
import { loadCompanies, type CompanyRow } from './data';
import { strings } from './strings';

/**
 * The companies as bubbles, one under the other (website: src/app/companies/page.tsx). Always the list: choose one to open it.
 */
export default function CompaniesScreen() {
  const s = useFeatureStrings(strings);
  const [rows, setRows] = useState<CompanyRow[]>();
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const list = await loadCompanies();
      setRows(list);
    } catch {
      setFailed(true);
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return <Page refreshing={false} onRefresh={() => void load()}>
    <Stack.Screen options={{ title: s.title }} />
    <Text style={styles.muted}>{s.sub}</Text>
    <Action label={s.add} onPress={() => router.push('/companies/new')} />
    {failed && <LoadFailure retry={() => void load()} />}
    {!rows && !failed && <Loading />}
    {rows && rows.length === 0 && <Card style={{ gap: 6 }}>
      <Text style={styles.bold}>{s.empty}</Text>
      <Text style={styles.muted}>{s.emptyBody}</Text>
    </Card>}
    {rows?.map(c => <Card key={c.id} style={{ gap: 6 }}>
      <Action secondary label={`${c.name} · ${s.live(c.live)}`}
        onPress={() => router.push({ pathname: '/companies/[id]', params: { id: c.id } })} />
    </Card>)}
  </Page>;
}
