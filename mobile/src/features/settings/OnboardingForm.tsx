import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Action, Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { supabase } from '@/lib/supabase';
import { theme } from '@/theme';
import { Choice, Feedback, Field, Fields, local } from './controls';
import { onboardingFields, onboardingOutcome, onboardingProblem } from './onboarding';
import { nameKeys, profileDraft, profileKeys, type Draft, type SettingsProfile } from './profile';
import { strings } from './strings';
import { useProfileAction } from './useProfileAction';

/** Website: src/app/onboarding/page.tsx for a young person: DreamPicker + ProfileFields → completeOnboarding. */
export function OnboardingForm({ profile }: { profile: SettingsProfile }) {
  const s = useFeatureStrings(strings);
  const { refresh } = useApp();
  const router = useRouter();
  const action = useProfileAction();
  const [draft, setDraft] = useState<Draft>(() => profileDraft(profile));
  const [outcome, setOutcome] = useState<'created' | 'fallback' | null>(null);

  function change(key: keyof Draft, value: string) {
    setDraft(previous => ({ ...previous, [key]: value }));
  }

  async function submit() {
    const problem = onboardingProblem(draft);
    if (problem) {
      action.setError(s[problem]);
      return;
    }
    await action.submit('completeOnboarding', onboardingFields(draft), async reply => {
      // the website always ends with a redirect to the new path; a plain "ok" means nothing was saved
      if (reply.kind !== 'redirect') {
        action.setError(s.saveError);
        return;
      }
      // the map and quests need the new path and steps
      await refresh();
      setOutcome(onboardingOutcome(reply.path));
    });
  }

  if (outcome) {
    return (
      <Card>
        <Text accessibilityRole="header" style={styles.title}>{s.created}</Text>
        {outcome === 'fallback' && <Text style={styles.text}>{s.createdFallback}</Text>}
        <Action label={s.viewPath} onPress={() => router.replace('/')} />
      </Card>
    );
  }

  const busy = action.busy;
  return (
    <>
      <View style={{ gap: 6 }}>
        <Text accessibilityRole="header" style={styles.heading}>{s.onboardingTitle}</Text>
        <Text style={styles.text}>{s.onboardingSub}</Text>
      </View>
      <Card style={{ gap: 18 }}>
        <Field field="dream" value={draft.dream} disabled={busy} change={value => change('dream', value)}>
          <View accessibilityRole="radiogroup" accessibilityLabel={s.suggestions} style={local.chips}>
            {s.ideas.map(idea => (
              <Choice key={idea} label={idea} selected={draft.dream === idea} disabled={busy}
                onPress={() => change('dream', idea)} />
            ))}
          </View>
          <Text style={styles.muted}>{s.dreamHint}</Text>
        </Field>
        <Fields keys={nameKeys} draft={draft} disabled={busy} change={change} />
        <Fields keys={profileKeys} draft={draft} disabled={busy} change={change} />
        <Feedback error message={action.error} />
        {busy && (
          <View accessibilityLiveRegion="polite" style={[styles.row, { alignItems: 'flex-start' }]}>
            <ActivityIndicator color={theme.brand} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.bold}>{s.building}</Text>
              <Text style={styles.muted}>{s.buildingHint}</Text>
            </View>
          </View>
        )}
        <Action label={busy ? s.building : s.createPath} disabled={busy} onPress={submit} />
      </Card>
      <Action secondary label={s.signOut} disabled={busy} onPress={() => void supabase.auth.signOut()} />
    </>
  );
}
