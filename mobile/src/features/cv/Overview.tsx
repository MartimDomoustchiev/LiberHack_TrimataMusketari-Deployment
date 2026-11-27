import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Action, Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { callAction } from '@/lib/bridge';
import { useFeatureStrings } from '@/lib/feature-strings';
import { openWeb, webUrl } from '@/lib/ui';
import { theme } from '@/theme';
import type { CvPageData } from './data';
import { Busy, CardTitle, CvPage, Notice, useSubmission } from './page';
import { strings } from './strings';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text accessibilityRole="header"
        style={[styles.muted, { fontFamily: 'Onest_700Bold', fontSize: 12, letterSpacing: 0.8 }]}>
        {title.toUpperCase()}
      </Text>
      {children}
    </View>
  );
}

/** The CV as the website's print page lays it out: name, headline, city, summary, experience, skills. */
function Preview({ cv, profile }: Pick<CvPageData, 'cv' | 'profile'>) {
  const s = useFeatureStrings(strings);
  if (!cv) return null;
  return (
    <Card style={{ padding: 20, gap: 18 }}>
      <View style={{ borderBottomWidth: 1, borderColor: theme.border, paddingBottom: 14, gap: 4 }}>
        <Text accessibilityRole="header" style={[styles.heading, { fontSize: 24 }]}>{profile.full_name}</Text>
        {!!profile.headline && <Text style={[styles.text, { fontSize: 16 }]}>{profile.headline}</Text>}
        {!!profile.city && <Text style={styles.muted}>{profile.city}</Text>}
      </View>
      <Section title={s.summary}>
        <Text style={[styles.text, { lineHeight: 22 }]}>{cv.summary}</Text>
      </Section>
      {cv.bullets.length > 0 && (
        <Section title={s.experience}>
          {cv.bullets.map(bullet => (
            <View key={bullet.achievement_id} style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: theme.orange }} />
              <Text style={[styles.text, { flex: 1, lineHeight: 22 }]}>{bullet.text}</Text>
            </View>
          ))}
        </Section>
      )}
      {cv.skills.length > 0 && (
        <Section title={s.skills}>
          <Text style={[styles.text, { lineHeight: 22 }]}>{cv.skills.join(' · ')}</Text>
        </Section>
      )}
    </Card>
  );
}

export default function Overview() {
  const s = useFeatureStrings(strings);
  const { language } = useApp();
  const { notice } = useLocalSearchParams<{ notice?: string }>();
  const [message, setMessage] = useState('');
  const [printFailed, setPrintFailed] = useState(false);
  const { submit, pending, error } = useSubmission();
  // a message belongs to the visit it was shown in
  useFocusEffect(useCallback(() => () => setMessage(''), []));

  async function generate(reload: () => Promise<void>) {
    setMessage('');
    if (notice) router.setParams({ notice: undefined });
    const result = await submit(() => callAction('generateCv', {}, language));
    if (!result || result.kind === 'unauthorized') return;
    if (result.kind === 'ok') setMessage(result.message ?? '');
    // reload after errors too: a slow AI reply can time out here while the website still saves the CV
    await reload();
  }

  async function print() {
    setPrintFailed(false);
    try {
      if (!webUrl) throw new Error('EXPO_PUBLIC_WEB_URL is not set');
      await openWeb('/cv/print');
    } catch {
      setPrintFailed(true);
    }
  }

  return (
    <CvPage title={s.title} topSignal={message || notice}>
      {({ cv, profile, achievements }, reload) => {
        const hasAchievements = achievements.length > 0;
        return (
          <>
            {notice === 'answers' && hasAchievements && <Notice>{s.answersSaved}</Notice>}
            {notice === 'saved' && !!cv && <Notice>{s.saved}</Notice>}
            {!!message && <Notice>{message}</Notice>}

            {cv && (
              <>
                <Preview profile={profile} cv={cv} />
                <Card>
                  <Action label={s.edit} disabled={pending} onPress={() => router.push('/cv/edit')} />
                  <Action label={s.print} secondary onPress={() => void print()} />
                  <Text style={[styles.muted, { textAlign: 'center' }]}>{s.printHint}</Text>
                  {printFailed && <Notice error>{s.printError}</Notice>}
                </Card>
              </>
            )}

            {!hasAchievements && (
              <Card style={{ gap: 12 }}>
                <CardTitle icon="question">{s.guided}</CardTitle>
                <Text style={styles.text}>{s.guideIntro}</Text>
                <Action label={s.startQuestions} onPress={() => router.push('/cv/questions')} />
                <Action label={s.log} secondary onPress={() => router.push('/log')} />
              </Card>
            )}

            <Card style={{ gap: 12 }}>
              <CardTitle icon={cv ? 'sparkles' : 'document'}>{cv ? s.regenTitle : s.generateTitle}</CardTitle>
              <Text style={styles.text}>{cv ? s.replaceNote : s.intro}</Text>
              {!hasAchievements && <Text style={styles.muted}>{s.needAchievement}</Text>}
              {pending && <Busy label={s.writing} />}
              {!!error && <Notice error>{error}</Notice>}
              <Action label={cv ? s.regenerate : s.generate} secondary={!!cv}
                disabled={pending || !hasAchievements} onPress={() => void generate(reload)} />
            </Card>
          </>
        );
      }}
    </CvPage>
  );
}
