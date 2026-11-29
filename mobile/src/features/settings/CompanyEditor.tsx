import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Action, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { supabase } from '@/lib/supabase';
import { theme } from '@/theme';
import { Feedback, local, ValueRow } from './controls';
import { COMPANY_ABOUT_MAX, COMPANY_MAX, COMPANY_WEBSITE_MAX, displayValue, type SettingsProfile } from './profile';
import { strings } from './strings';
import { useProfileAction } from './useProfileAction';

type Extras = { about: string; website: string };

/**
 * The company name, what the company does and its website, as on the website's company settings page
 * (changeCompany): with a name the person gets "My company" and can post listings; clearing the name removes the
 * company with what was said about it. Closed it shows the values, open it shows the boxes. About and website are
 * left out until migration 74 has created the columns.
 */
export function CompanyEditor({ profile, reload }: { profile: SettingsProfile; reload: () => Promise<void> }) {
  const s = useFeatureStrings(strings);
  const { refresh } = useApp();
  const action = useProfileAction();
  const [extras, setExtras] = useState<Extras | null>(null);
  const [draft, setDraft] = useState<{ name: string; about: string; website: string } | null>(null);
  const [saved, setSaved] = useState('');
  const company = (profile.company_name ?? '').trim();

  const loadExtras = useCallback(async () => {
    const { data, error } = await supabase.from('profiles').select('company_about, company_website').eq('id', profile.id).maybeSingle();
    setExtras(error || !data ? null : { about: String(data.company_about ?? ''), website: String(data.company_website ?? '') });
  }, [profile.id]);
  useEffect(() => { void loadExtras(); }, [loadExtras]);

  function open() {
    setSaved('');
    action.setError('');
    setDraft({ name: company, about: extras?.about ?? '', website: extras?.website ?? '' });
  }

  async function save(next: { name: string; about: string; website: string }) {
    const fields: Record<string, string> = { company_name: next.name.trim() };
    // only sent when the columns exist; an older server just ignores them
    if (extras) {
      fields.company_about = next.about.trim();
      fields.company_website = next.website.trim();
    }
    await action.submit('changeCompany', fields, async reply => {
      if (reply.kind !== 'ok') {
        action.setError(s.saveError);
        return;
      }
      await Promise.all([reload(), loadExtras()]);
      void refresh(); // the app shows or hides "My company"
      setDraft(null);
      setSaved(reply.message || s.saved);
    });
  }

  if (draft) {
    const set = (patch: Partial<typeof draft>) => setDraft(previous => previous && { ...previous, ...patch });
    return (
      <View style={{ gap: 14 }}>
        <View style={{ gap: 6 }}>
          <Text style={styles.bold}>{s.companyLabel}</Text>
          <TextInput accessibilityLabel={s.companyLabel} editable={!action.busy} value={draft.name}
            onChangeText={name => set({ name })} maxLength={COMPANY_MAX} autoComplete="organization" autoCapitalize="words"
            placeholderTextColor={theme.muted} style={[styles.text, local.field, action.busy && { opacity: 0.6 }]} />
          <Text style={styles.muted}>{s.companyHint}</Text>
        </View>
        {extras && <>
          <View style={{ gap: 6 }}>
            <Text style={styles.bold}>{s.companyAbout}</Text>
            <TextInput accessibilityLabel={s.companyAbout} editable={!action.busy} value={draft.about}
              onChangeText={about => set({ about })} maxLength={COMPANY_ABOUT_MAX} multiline
              placeholderTextColor={theme.muted}
              style={[styles.text, local.field, { minHeight: 104, textAlignVertical: 'top' }, action.busy && { opacity: 0.6 }]} />
            <Text style={styles.muted}>{s.companyAboutHint}</Text>
          </View>
          <View style={{ gap: 6 }}>
            <Text style={styles.bold}>{s.companyWebsite}</Text>
            <TextInput accessibilityLabel={s.companyWebsite} editable={!action.busy} value={draft.website}
              onChangeText={website => set({ website })} maxLength={COMPANY_WEBSITE_MAX} autoComplete="url"
              keyboardType="url" autoCapitalize="none" autoCorrect={false} placeholderTextColor={theme.muted}
              style={[styles.text, local.field, action.busy && { opacity: 0.6 }]} />
            <Text style={styles.muted}>{s.companyWebsiteHint}</Text>
          </View>
        </>}
        <Feedback error message={action.error} />
        <View style={{ gap: 4 }}>
          <Action label={action.busy ? s.saving : s.companySave} disabled={action.busy} onPress={() => void save(draft)} />
          {!!company && <Action secondary label={s.removeCompany} disabled={action.busy}
            onPress={() => void save({ name: '', about: '', website: '' })} />}
          <Action secondary label={s.cancel} disabled={action.busy} onPress={() => setDraft(null)} />
        </View>
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      <ValueRow label={s.companyLabel} value={displayValue(company, s.notSet)} />
      {!!extras?.about && <ValueRow label={s.companyAbout} value={extras.about} />}
      {!!extras?.website && <ValueRow label={s.companyWebsite} value={extras.website} />}
      <Feedback message={saved} />
      <Action secondary label={company ? s.editCompany : s.addCompany} onPress={open} />
      {!!company && <Action label={s.goCompany} onPress={() => router.push('/company')} />}
    </View>
  );
}
