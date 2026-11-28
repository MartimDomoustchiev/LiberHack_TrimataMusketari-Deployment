import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';
import { Action, Card, Mark, ProgressBar, Screen, StatusPill, styles } from '@/components';
import { Ionicons } from '@/components/icons';
import { NotificationBell } from '@/features/hub/NotificationBell';
import { InternshipsMapCard } from '@/features/internships/map-card';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { strings as interviewStrings } from './interview/strings';
import { buildLearnView, type ChapterItem, type LessonItem } from './model';
import { strings, type LearnStrings } from './strings';

function LessonRow({ lesson, s }: { lesson: LessonItem; s: LearnStrings }) {
  const locked = lesson.status === 'locked';
  const done = lesson.status === 'done';
  const label = s.lessonRow(lesson.title, s.stateLabel[lesson.status]);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: locked }}
    disabled={locked} onPress={() => router.push(`/learn/${lesson.id}`)}
    style={({ pressed }) => ({
      minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6,
      paddingHorizontal: 10, borderRadius: 12, backgroundColor: pressed ? theme.background : 'transparent',
      opacity: locked ? 0.55 : 1,
    })}>
    <Ionicons name={done ? 'checkmark-circle' : locked ? 'lock-closed' : 'chevron-forward'} size={20}
      color={done ? theme.success : locked ? theme.muted : theme.brand} />
    <Text style={{ ...styles.text, flex: 1, color: locked ? theme.muted : theme.ink }}>{lesson.title}</Text>
  </Pressable>;
}

function Chapter({ chapter, s }: { chapter: ChapterItem; s: LearnStrings }) {
  const i = useFeatureStrings(interviewStrings);
  const { done, total } = chapter.progress;
  return <Card>
    <View style={{ ...styles.row, flexWrap: 'wrap' }}>
      <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: theme.lavender }}>
        <Text style={{ fontFamily: 'Onest_600SemiBold', fontSize: 13, color: theme.violet }}>{s.levels[chapter.level]}</Text>
      </View>
    </View>
    <Text accessibilityRole="header" style={styles.title}>{chapter.title}</Text>
    {!!chapter.goal && <Text style={styles.text}>{chapter.goal}</Text>}
    <View accessible accessibilityRole="progressbar" accessibilityLabel={s.chapterProgress(done, total)}
      accessibilityValue={{ min: 0, max: total, now: done }} style={{ gap: 6 }}>
      <ProgressBar value={total > 0 ? done / total : 0} />
      <Text style={styles.muted}>{s.chapterProgress(done, total)}</Text>
    </View>
    {chapter.skipped ? <Text style={styles.muted}>{s.skipped}</Text>
      : chapter.testOut && <Text style={styles.muted}>{s.testOut}</Text>}
    {chapter.steps.map(step => <View key={step.id} style={{ gap: 2, marginTop: 6 }}>
      <Text style={styles.bold}>{step.title}</Text>
      {step.lessons.map(lesson => <LessonRow key={lesson.id} lesson={lesson} s={s} />)}
    </View>)}
    <Action secondary label={i.chapterInterview} onPress={() => router.push(`/learn/interview/${chapter.id}`)} />
  </Card>;
}

/**
 * The home tab for a user with a v3 learning path (chapters instead of the quiz map): the next lesson to continue with,
 * then every chapter with its lessons. Mirrors the website's /learn and /path. Users with a v2 path keep the Map.
 */
export default function LearnHome() {
  const { data, refresh, refreshing, error, t } = useApp();
  const s = useFeatureStrings(strings);
  const learn = data?.learn;
  const view = useMemo(() => learn ? buildLearnView(learn) : null, [learn]);
  if (!data || !learn || !view) return null;
  const next = view.nextLesson;
  return <Screen tab refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}>
    <StatusPill />
    <View style={{ ...styles.row, gap: 12 }}>
      <Mark size={32} />
      <View style={{ flex: 1, gap: 1 }}>
        <Text accessibilityRole="header" style={styles.heading}>{s.title}</Text>
        <Text style={styles.muted}>{learn.path.dream}</Text>
      </View>
      <NotificationBell />
    </View>
    <InternshipsMapCard />
    {error && <Card><Text accessibilityRole="alert" style={styles.text}>{t('error')}</Text>
      <Action secondary label={t('retry')} onPress={() => void refresh()} /></Card>}
    <Card>
      <Text style={styles.muted}>{s.nextLesson}</Text>
      {next ? <>
        <Text accessibilityRole="header" style={styles.title}>{next.title}</Text>
        <Text style={styles.muted}>{[next.chapterTitle, next.stepTitle].filter(Boolean).join(' › ')}</Text>
        <Action label={s.continue} onPress={() => router.push(`/learn/${next.id}`)} />
      </> : <Text style={styles.text}>{s.nothingNext}</Text>}
      <View accessible accessibilityRole="progressbar" accessibilityLabel={s.overall(view.progress.done, view.progress.total)}
        accessibilityValue={{ min: 0, max: view.progress.total, now: view.progress.done }} style={{ gap: 6 }}>
        <ProgressBar value={view.progress.total > 0 ? view.progress.done / view.progress.total : 0} />
        <Text style={styles.muted}>{s.overall(view.progress.done, view.progress.total)}</Text>
      </View>
    </Card>
    {view.chapters.map(chapter => <Chapter key={chapter.id} chapter={chapter} s={s} />)}
    <Action secondary label={s.startNewPath} onPress={() => router.push('/learn/new')} />
  </Screen>;
}
