import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { Action, Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { callAction } from '@/lib/bridge';
import { useFeatureStrings } from '@/lib/feature-strings';
import { Field, Notice, Page } from '@/features/progress/ui';
import { COMPANY_ABOUT_MAX, COMPANY_NAME_MAX, COMPANY_WEBSITE_MAX, companyNameProblem, websiteProblem } from './model';
import { strings } from './strings';

/** Creates a company; the person is its first owner (website: src/app/companies/new/page.tsx). */
export default function NewCompany() {
  const { language } = useApp();
  const s = useFeatureStrings(strings);
  const [name, setName] = useState('');
  const [about, setAbout] = useState('');
  const [website, setWebsite] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  async function create() {
    if (sending) return;
    if (companyNameProblem(name)) return setError(s.errName);
    if (websiteProblem(website)) return setError(s.errWebsite);
    setSending(true);
    setError('');
    const res = await callAction('createCompany', { name: name.trim(), about: about.trim(), website: website.trim() }, language);
    setSending(false);
    if (res.kind === 'redirect') {
      const id = res.path.match(/\/companies\/([0-9a-f-]{36})/i)?.[1];
      if (id) return router.replace({ pathname: '/companies/[id]', params: { id } });
    }
    if (res.kind === 'ok') return router.replace('/companies');
    setError(res.kind === 'error' ? res.message : s.errGeneric);
  }

  return <Page>
    <Stack.Screen options={{ title: s.newTitle }} />
    <Text style={styles.muted}>{s.newSub}</Text>
    <Card style={{ gap: 14 }}>
      <Field label={s.name} value={name} onChangeText={setName} maxLength={COMPANY_NAME_MAX} editable={!sending} />
      <Field label={s.about} value={about} onChangeText={setAbout} maxLength={COMPANY_ABOUT_MAX} multiline editable={!sending} note={s.aboutHint} />
      <Field label={s.website} value={website} onChangeText={setWebsite} maxLength={COMPANY_WEBSITE_MAX} editable={!sending}
        autoCapitalize="none" keyboardType="url" note={s.websiteHint} />
      {!!error && <Notice text={error} tone="error" />}
      <Action label={sending ? s.saving : s.create} disabled={sending} onPress={() => void create()} />
      <Action secondary label={s.cancel} disabled={sending} onPress={() => router.back()} />
    </Card>
  </Page>;
}
