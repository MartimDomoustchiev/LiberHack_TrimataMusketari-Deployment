import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { Action, Card, ProgressBar, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { callAction } from '@/lib/bridge';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { Field } from './Field';
import { CvIcon } from './icons';
import { hasAnswer, limits, questionKeys, type Answers } from './model';
import { CvPage, Notice, useSubmission } from './page';
import { strings } from './strings';

/** The website's three guided questions (guidedAnswersAction), one per step. */
function Questions() {
  const { language, refresh } = useApp();
  const s = useFeatureStrings(strings);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Answers>({ school: '', help: '', proud: '' });
  const [missingAnswer, setMissingAnswer] = useState(false);
  const { pending, error, submit } = useSubmission();
  const key = questionKeys[step];
  const [prompt, example] = s.prompts[key];
  const total = questionKeys.length;
  const last = step === total - 1;
  const empty = answers[key].trim().length === 0;

  async function next() {
    if (!last) {
      setStep(step + 1);
      return;
    }
    if (!hasAnswer(answers)) {
      setMissingAnswer(true);
      return;
    }
    const result = await submit(() => callAction('guidedAnswers', answers, language));
    // the website finishes with a redirect to /cv?notice=answers
    if (result?.kind === 'ok' || result?.kind === 'redirect') {
      void refresh();
      router.dismissTo({ pathname: '/cv', params: { notice: 'answers' } });
    }
  }

  return (
    <>
      <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: theme.lavender }}>
        <CvIcon name="question" size={24} color={theme.violet} />
        <Text style={[styles.text, { flex: 1 }]}>{s.guideIntro}</Text>
      </Card>
      <Card style={{ gap: 14 }}>
        <Text style={styles.muted} accessibilityLiveRegion="polite">{s.question(step + 1, total)}</Text>
        <ProgressBar value={(step + 1) / total} />
        <Text accessibilityRole="header" style={styles.title}>{prompt}</Text>
        <Field key={key} accessibilityLabel={prompt} placeholder={example} value={answers[key]}
          maxLength={limits.answer} editable={!pending} autoFocus
          onChangeText={value => {
            setMissingAnswer(false);
            setAnswers(previous => ({ ...previous, [key]: value }));
          }} />
        {missingAnswer && <Notice error>{s.answerRequired}</Notice>}
        {!!error && <Notice error>{error}</Notice>}
        <Action label={pending ? s.saving : last ? s.saveAnswers : empty ? s.skip : s.next}
          disabled={pending} onPress={() => void next()} />
        {step > 0 && <Action secondary label={s.back} disabled={pending} onPress={() => setStep(step - 1)} />}
      </Card>
    </>
  );
}

export default function Guided() {
  const s = useFeatureStrings(strings);
  return (
    <CvPage title={s.guidedTitle}>
      {data => (data.achievements.length > 0 ? <Redirect href="/cv" /> : <Questions />)}
    </CvPage>
  );
}
