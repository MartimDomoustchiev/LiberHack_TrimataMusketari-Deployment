import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Action, Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { callAction } from '@/lib/bridge';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { loadLog } from './data';
import {
  achievementDraft, achievementError, achievementFields, LIMITS, skillChips,
  type Draft, type DraftError, type PathStep,
} from './model';
import { strings } from './strings';
import { Chips, Field, LoadFailure, Loading, Notice, Page } from './ui';
import { carryFeedback, useProgressScreen } from './useProgressScreen';

function StepChoice({ steps, value, disabled, onChange }: {
  steps: PathStep[];
  value: string;
  disabled: boolean;
  onChange: (id: string) => void;
}) {
  const l = useFeatureStrings(strings);
  const options = [{ id: '', label: l.notLinked }, ...steps.map(step => ({
    id: step.id,
    label: `${step.position}. ${step.title}`,
  }))];
  return <View style={{ gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel={l.pathStep}>
    <Text style={styles.bold}>{l.pathStep}</Text>
    <View style={{ borderWidth: 1, borderColor: theme.border, borderRadius: 12, overflow: 'hidden' }}>
      {options.map((option, index) => {
        const selected = option.id === value;
        return <Pressable key={option.id || 'none'} accessibilityRole="radio" accessibilityLabel={option.label}
          accessibilityState={{ checked: selected, disabled }} disabled={disabled}
          onPress={() => onChange(option.id)}
          style={({ pressed }) => [styles.row, {
            minHeight: 48,
            paddingHorizontal: 14,
            paddingVertical: 10,
            backgroundColor: selected ? theme.softOrange : pressed ? theme.background : theme.card,
            borderTopWidth: index ? 1 : 0,
            borderColor: theme.border,
          }]}>
          <View style={{
            width: 22, height: 22, borderRadius: 11, borderWidth: 2,
            borderColor: selected ? theme.brand : theme.border,
            alignItems: 'center', justifyContent: 'center',
          }}>
            {selected ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: theme.brand }} /> : null}
          </View>
          <Text style={[styles.text, { flex: 1, color: selected ? theme.ink : theme.text }]}>{option.label}</Text>
        </Pressable>;
      })}
    </View>
    <Text style={styles.muted}>{l.linkHint}</Text>
  </View>;
}

/** Add (/log/new, optional ?step=<id>) or edit (/log/<id>) an achievement, like the website's log forms. */
export default function AchievementForm({ mode }: { mode: 'new' | 'edit' }) {
  const l = useFeatureStrings(strings);
  const router = useRouter();
  const { language, refresh } = useApp();
  const params = useLocalSearchParams<{ id?: string; step?: string }>();
  const id = mode === 'edit' && typeof params.id === 'string' ? params.id : undefined;
  const presetStep = typeof params.step === 'string' ? params.step : '';
  const screen = useProgressScreen(loadLog);
  const { data } = screen;
  const item = id ? data?.achievements.find(achievement => achievement.id === id) : undefined;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [problem, setProblem] = useState<DraftError | null>(null);
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!data || draft) return;
    if (mode === 'new') {
      const known = data.steps.some(step => step.id === presetStep);
      setDraft(achievementDraft(undefined, known ? presetStep : ''));
    } else if (item) {
      setDraft(achievementDraft(item));
    }
  }, [data, draft, item, mode, presetStep]);

  function leave() {
    if (router.canGoBack()) router.back();
    else router.replace('/log');
  }

  function change(key: keyof Draft, value: string) {
    setDraft(previous => previous && { ...previous, [key]: value });
    setProblem(null);
    setServerError('');
  }

  async function save() {
    if (!draft || saving) return;
    const found = achievementError(draft);
    setProblem(found);
    setServerError('');
    if (found) return;
    setSaving(true);
    const result = await callAction(
      id ? 'updateAchievement' : 'addAchievement',
      achievementFields(draft, id),
      language,
    );
    setSaving(false);
    if (result.kind === 'unauthorized') return;
    if (result.kind === 'error') {
      setServerError(result.message);
      return;
    }
    const message = result.kind === 'ok' ? result.message ?? '' : '';
    if (message) carryFeedback({ place: 'top', error: false, text: message });
    void refresh();
    leave();
  }

  const title = mode === 'new' ? l.newAchievement : l.editAchievement;
  const missing = mode === 'edit' && data && !item;

  return <>
    <Stack.Screen options={{ title, headerBackButtonDisplayMode: 'minimal' }} />
    <Page>
      {!data && screen.loadError ? <LoadFailure retry={() => void screen.reload()} /> : null}
      {!data && !screen.loadError ? <Loading /> : null}
      {missing
        ? <Card>
          <Notice text={l.notFound} tone="error" />
          <Action label={l.backToLog} secondary onPress={() => router.replace('/log')} />
        </Card>
        : null}
      {draft && !missing
        ? <>
          {mode === 'edit'
            ? <Notice text={l.editWarning} tone="warning" />
            : <Text style={[styles.muted, { fontSize: 14, lineHeight: 20 }]}>{l.logSub}</Text>}
          <Card style={{ gap: 18 }}>
            <Field label={l.what} value={draft.title} placeholder={l.whatHint}
              maxLength={LIMITS.achievementTitle} error={problem === 'titleError'} editable={!saving}
              onChangeText={value => change('title', value)} />
            <Field label={l.details} value={draft.description} placeholder={l.detailsHint} multiline
              maxLength={LIMITS.achievementDescription} editable={!saving}
              onChangeText={value => change('description', value)} />
            <View style={{ gap: 8 }}>
              <Field label={l.skills} value={draft.skills} placeholder={l.skillsHint} note={l.skillsNote}
                maxLength={LIMITS.skills} autoCapitalize="none" editable={!saving}
                onChangeText={value => change('skills', value)} />
              <Chips items={skillChips(draft.skills)} />
            </View>
            {mode === 'new' && data && data.steps.length
              ? <StepChoice steps={data.steps} value={draft.step_id} disabled={saving}
                onChange={value => change('step_id', value)} />
              : null}
            <Field label={l.date} value={draft.achieved_on} note={l.dateNote} placeholder="2026-11-25"
              maxLength={10} keyboardType="numbers-and-punctuation" autoCorrect={false}
              autoCapitalize="none" error={problem === 'dateError'} editable={!saving}
              onChangeText={value => change('achieved_on', value)} />
            <Field label={l.proof} value={draft.proof_url} placeholder="https://…"
              maxLength={LIMITS.proof} keyboardType="url" autoCapitalize="none" autoCorrect={false}
              error={problem === 'urlError'} editable={!saving}
              onChangeText={value => change('proof_url', value)} />
            {problem ? <Notice text={l[problem]} tone="error" /> : null}
            {serverError ? <Notice text={serverError} tone="error" /> : null}
            <Action label={saving ? l.saving : mode === 'new' ? l.save : l.saveChanges}
              disabled={saving} onPress={() => void save()} />
            <Action label={l.cancel} secondary disabled={saving} onPress={leave} />
          </Card>
        </>
        : null}
    </Page>
  </>;
}
