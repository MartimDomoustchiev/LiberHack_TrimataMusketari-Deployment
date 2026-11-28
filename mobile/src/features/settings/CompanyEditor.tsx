import { router } from 'expo-router';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Action, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { Feedback, local, ValueRow } from './controls';
import { COMPANY_MAX, displayValue, type SettingsProfile } from './profile';
import { strings } from './strings';
import { useProfileAction } from './useProfileAction';

/**
 * The company name, as on the website's settings page (changeCompany): with a name the person gets "My company" and
 * can post listings; clearing it removes the company. Closed it shows the name, open it shows the box.
 */
export function CompanyEditor({ profile, reload }: { profile: SettingsProfile; reload: () => Promise<void> }) {
  const s = useFeatureStrings(strings);
  const { refresh } = useApp();
  const action = useProfileAction();
  const [draft, setDraft] = useState<string | null>(null);
  const [saved, setSaved] = useState('');
  const company = (profile.company_name ?? '').trim();

  function open() {
    setSaved('');
    action.setError('');
    setDraft(company);
  }

  async function save(value: string) {
    await action.submit('changeCompany', { company_name: value.trim() }, async reply => {
      if (reply.kind !== 'ok') {
        action.setError(s.saveError);
        return;
      }
      await reload();
      void refresh(); // the app shows or hides "My company"
      setDraft(null);
      setSaved(reply.message || s.saved);
    });
  }

  if (draft !== null) {
    return (
      <View style={{ gap: 14 }}>
        <View style={{ gap: 6 }}>
          <Text style={styles.bold}>{s.companyLabel}</Text>
          <TextInput accessibilityLabel={s.companyLabel} editable={!action.busy} value={draft} onChangeText={setDraft}
            maxLength={COMPANY_MAX} autoComplete="organization" autoCapitalize="words" placeholderTextColor={theme.muted}
            style={[styles.text, local.field, action.busy && { opacity: 0.6 }]} />
          <Text style={styles.muted}>{s.companyHint}</Text>
        </View>
        <Feedback error message={action.error} />
        <View style={{ gap: 4 }}>
          <Action label={action.busy ? s.saving : s.companySave} disabled={action.busy} onPress={() => void save(draft)} />
          {!!company && <Action secondary label={s.removeCompany} disabled={action.busy} onPress={() => void save('')} />}
          <Action secondary label={s.cancel} disabled={action.busy} onPress={() => setDraft(null)} />
        </View>
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      <ValueRow label={s.companyLabel} value={displayValue(company, s.notSet)} />
      <Feedback message={saved} />
      <Action secondary label={company ? s.editCompany : s.addCompany} onPress={open} />
      {!!company && <Action label={s.goCompany} onPress={() => router.push('/company')} />}
    </View>
  );
}
