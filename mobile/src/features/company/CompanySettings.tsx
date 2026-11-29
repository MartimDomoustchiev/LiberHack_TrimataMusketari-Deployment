import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { Action, Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { callAction } from '@/lib/bridge';
import { useFeatureStrings } from '@/lib/feature-strings';
import { useFocusedRead } from '@/features/internships/hooks';
import { Field, LoadFailure, Loading, Notice, Page, TextButton } from '@/features/progress/ui';
import { loadCompany, loadOwners } from './data';
import { BackRow } from './shared';
import { COMPANY_ABOUT_MAX, COMPANY_NAME_MAX, COMPANY_WEBSITE_MAX, companyNameProblem, OWNER_CODE, websiteProblem } from './model';
import { strings } from './strings';

type CompanyCall = 'updateCompany' | 'addCompanyOwner' | 'removeCompanyOwner' | 'leaveCompany';

/** Company settings: name, about, website, the owners, adding an owner with a code, leaving (website: src/app/companies/[id]/settings). */
export default function CompanySettings() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const companyId = String(id ?? '');
  const { language, session, refresh } = useApp();
  const s = useFeatureStrings(strings);
  const me = session?.user.id ?? '';
  const read = useFocusedRead(useCallback(async () => {
    const company = await loadCompany(companyId);
    if (!company) return null;
    return { company, owners: await loadOwners(companyId) };
  }, [companyId]));
  const [edits, setEdits] = useState<{ name?: string; about?: string; website?: string }>({});
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function act(action: CompanyCall, fields: Record<string, string>, done: string): Promise<boolean> {
    setBusy(true);
    setError('');
    setMessage('');
    const res = await callAction(action, fields, language);
    setBusy(false);
    if (res.kind === 'error') {
      setError(res.message);
      return false;
    }
    if (res.kind === 'unauthorized') {
      setError(s.errGeneric);
      return false;
    }
    void refresh();
    if (action === 'leaveCompany') {
      router.replace('/companies');
      return true;
    }
    setMessage(done);
    void read.reload();
    return true;
  }

  const data = read.data;
  if (data === undefined && !read.error) return <Page><Loading /></Page>;
  if (data === undefined) return <Page><LoadFailure retry={() => void read.reload()} /></Page>;
  if (data === null) return <Page><Card><Text style={styles.bold}>{s.notFound}</Text></Card></Page>;

  const isCreator = data.company.created_by === me;
  const name = edits.name ?? data.company.name;
  const about = edits.about ?? data.company.about;
  const website = edits.website ?? data.company.website;
  return <Page>
    <Stack.Screen options={{ title: s.settings }} />
    <BackRow label={data.company.name} to={`/companies/${companyId}`} />

    <Card style={{ gap: 14 }}>
      <Field label={s.name} value={name} maxLength={COMPANY_NAME_MAX} editable={!busy}
        onChangeText={v => setEdits(e => ({ ...e, name: v }))} />
      <Field label={s.about} value={about} maxLength={COMPANY_ABOUT_MAX} multiline editable={!busy} note={s.aboutHint}
        onChangeText={v => setEdits(e => ({ ...e, about: v }))} />
      <Field label={s.website} value={website} maxLength={COMPANY_WEBSITE_MAX} editable={!busy} autoCapitalize="none"
        keyboardType="url" note={s.websiteHint} onChangeText={v => setEdits(e => ({ ...e, website: v }))} />
      <Action label={busy ? s.saving : s.save} disabled={busy} onPress={() => {
        if (companyNameProblem(name)) {
          setError(s.errName);
          return;
        }
        if (websiteProblem(website)) {
          setError(s.errWebsite);
          return;
        }
        void act('updateCompany', { id: companyId, name: name.trim(), about: about.trim(), website: website.trim() }, s.saved);
      }} />
      {!!error && <Notice text={error} tone="error" />}
      {!!message && <Notice text={message} />}
    </Card>

    <Card style={{ gap: 12 }}>
      <Text style={styles.title}>{s.owners}</Text>
      <Text style={styles.muted}>{s.ownersSub}</Text>
      {data.owners.map(o => <View key={o.user_id} style={[styles.row, { justifyContent: 'space-between', flexWrap: 'wrap' }]}>
        <Text style={styles.bold}>{o.full_name || s.candidate}{o.is_creator ? ` · ${s.creator}` : ''}</Text>
        {isCreator && !o.is_creator && <TextButton label={s.removeOwner} danger disabled={busy}
          onPress={() => void act('removeCompanyOwner', { id: companyId, user_id: o.user_id }, s.saved)} />}
      </View>)}
      <Field label={s.ownerCode} value={code} maxLength={12} autoCapitalize="characters" autoCorrect={false} editable={!busy}
        onChangeText={v => setCode(v.toUpperCase())} />
      <Action secondary label={s.addOwnerBtn} disabled={busy || !OWNER_CODE.test(code.trim())} onPress={async () => {
        if (await act('addCompanyOwner', { id: companyId, code: code.trim() }, s.ownerAdded)) setCode('');
      }} />
    </Card>

    <Card style={{ gap: 10 }}>
      <Text style={styles.muted}>{s.leaveConfirm}</Text>
      <TextButton label={s.leave} danger disabled={busy} onPress={() => void act('leaveCompany', { id: companyId }, s.saved)} />
    </Card>
  </Page>;
}
