import { Stack, router, useNavigation } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Text, TextInput, View } from 'react-native';
import { Card, Screen, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { BigButton, Spinner } from '../quiz/parts';
import { createPath } from './api';
import { cleanDream, dreamCharactersNeeded, MAX_DREAM_LENGTH } from './create';
import { strings, type LearnStrings } from './strings';

function CreatingPath({ s }: { s: LearnStrings['create'] }) {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    if (stage >= s.progress.length - 1) return;
    const timer = setTimeout(() => setStage(stage + 1), 15_000);
    return () => clearTimeout(timer);
  }, [stage, s.progress.length]);

  return <Card style={{ alignItems: 'center', paddingVertical: 22 }}>
    <Spinner />
    <Text accessibilityRole="header" style={{ ...styles.title, textAlign: 'center' }}>{s.pending}</Text>
    <Text accessibilityLiveRegion="polite" style={{ ...styles.bold, color: theme.brand, textAlign: 'center' }}>
      {s.progress[stage]}
    </Text>
    <Text style={{ ...styles.muted, textAlign: 'center' }}>{s.pendingNote}</Text>
  </Card>;
}

export default function CreatePathScreen() {
  const { data, language, refresh } = useApp();
  const s = useFeatureStrings(strings).create;
  const headerHeight = useHeaderHeight();
  const navigation = useNavigation();
  const [dream, setDream] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(false);
  const submitting = useRef(false);
  const replacing = Boolean(data?.learn || data?.steps.length);
  const valid = cleanDream(dream) !== null;
  const needed = valid ? 0 : dreamCharactersNeeded(dream);
  const hint = needed > 0 ? s.charactersNeeded(needed) : undefined;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function submit() {
    if (!valid || submitting.current) return;
    const isActive = () => mounted.current && navigation.isFocused();
    submitting.current = true;
    setPending(true);
    setError(null);
    Keyboard.dismiss();
    try {
      const result = await createPath(dream, language, s.unconfirmed);
      if (result.kind === 'unauthorized') return;

      // The save can finish after the user leaves the form. Only the shared data should update then.
      if (result.kind === 'ok' || result.message === s.unconfirmed || !isActive()) await refresh();
      if (!isActive()) return;
      if (result.kind === 'ok') router.dismissTo('/map');
      else setError(result.message);
    } finally {
      submitting.current = false;
      if (mounted.current) setPending(false);
    }
  }

  return <>
    <Stack.Screen options={{ title: s.title }} />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'web' ? undefined : 'padding'}
      keyboardVerticalOffset={headerHeight}>
      <Screen>
        <Card style={{ gap: 14 }}>
          <View style={{ gap: 6 }}>
            <Text style={styles.bold}>{s.dream}</Text>
            <TextInput accessibilityLabel={s.dream} accessibilityHint={hint} value={dream} onChangeText={setDream}
              editable={!pending} maxLength={MAX_DREAM_LENGTH} multiline={false} returnKeyType="done"
              submitBehavior="submit" onSubmitEditing={() => void submit()}
              style={{ ...styles.text, minHeight: 48, borderWidth: 1, borderColor: theme.border, borderRadius: 12,
                paddingHorizontal: 12, paddingVertical: 10, backgroundColor: pending ? theme.background : theme.card }} />
            {hint && <Text style={styles.muted}>{hint}</Text>}
          </View>
          {replacing && <Text style={{ ...styles.text, padding: 12, borderRadius: 12,
            backgroundColor: theme.goldSoft, color: theme.goldInk }}>{s.warning}</Text>}
          <BigButton label={replacing ? s.replace : s.submit} disabled={pending || !valid} onPress={() => void submit()} />
          {!!error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
            style={{ ...styles.text, color: theme.danger }}>{error}</Text>}
        </Card>
        {pending && <CreatingPath s={s} />}
      </Screen>
    </KeyboardAvoidingView>
  </>;
}
