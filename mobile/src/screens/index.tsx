import { router } from 'expo-router';
import { Ionicons } from '@/components/icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Action, Card, MapBackdrop, Mark, StatusPill, styles } from '@/components';
import { InternshipsMapCard } from '@/features/internships/map-card';
import { useApp } from '@/lib/app-context';
import { careerTheme } from '@/lib/career';
import { AppData, Step } from '@/lib/data';
import { NotificationBell } from '@/features/hub/NotificationBell';
import { CloseButton } from '@/features/quiz/parts';
import { MapLessons, NodeLessonCount } from '@/features/quiz/MapLessons';
import {
  currentPosition, finishedCount, lessonProgress, stepLessons, type LessonState,
} from '@/features/quiz/model';
import { LESSONS_PER_STEP } from '@/features/quiz/rules';
import { strings as quizStrings } from '@/features/quiz/strings';
import { theme } from '@/theme';

function StepNode({ step, index, current, language, lessons, onPress }: {
  step: Step; index: number; current: boolean; language: 'bg' | 'en'; lessons: number | null; onPress: () => void;
}) {
  const locked = !step.done && !current;
  const size = current ? 62 : 52;
  // finished lessons of an unlocked step, as a small "2/3" under its node
  const label = lessons === null ? step.title
    : `${step.title}, ${quizStrings[language].nodeProgress(lessons, LESSONS_PER_STEP)}`;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={{ height: 112, flexDirection: index % 2 ? 'row-reverse' : 'row', alignItems: 'center',
      gap: 12, paddingHorizontal: 18 }}>
    <View style={{ width: size, height: size, borderRadius: 40,
      alignItems: 'center', justifyContent: 'center', borderWidth: current ? 6 : 0,
      borderColor: '#ffd9b9', backgroundColor: locked ? '#e6e4ee' : theme.orange }}>
      <Ionicons name={step.done ? 'checkmark' : locked ? 'lock-closed' : 'navigate'} size={23}
        color={locked ? theme.muted : '#fff'} />
      {lessons !== null && <View style={{ position: 'absolute', top: size - (current ? 6 : 0) + 3,
        left: -20, right: -20, alignItems: 'center' }}>
        <NodeLessonCount done={lessons} total={LESSONS_PER_STEP} />
      </View>}
    </View>
    <Card style={{ flex: 1, padding: 12 }}>
      <Text style={styles.muted}>{current ? (language === 'bg' ? 'Следваща стъпка · ' : 'Next step · ') : ''}
        {language === 'bg' ? 'Етап' : 'Stage'} {step.position}</Text>
      <Text style={styles.bold} numberOfLines={2}>{step.title}</Text>
    </Card>
  </Pressable>;
}
function MapRoute({ steps, current, onSelect, language, lessons }: {
  steps: Step[]; current: number; onSelect: (step: Step) => void; language: 'bg' | 'en';
  lessons: Map<string, LessonState[]> | null;
}) {
  const reversed = [...steps].reverse();
  const height = reversed.length * 112;
  let path = '';
  reversed.forEach((_, i) => {
    const x = i % 2 ? 300 : 44;
    const y = i * 112 + 56;
    path += i === 0 ? `M ${x} ${y}` : ` C ${x === 44 ? 300 : 44} ${y - 56}, ${x} ${y - 56}, ${x} ${y}`;
  });
  return <View>
    <Svg width="100%" height={height} viewBox={`0 0 344 ${height}`}
      preserveAspectRatio="none" style={{ position: 'absolute' }}>
      <Path d={path} fill="none" stroke={theme.muted} strokeWidth="3" strokeDasharray="7 7" opacity="0.45" />
      {reversed.slice(1).map((step, offset) => {
        const index = offset + 1;
        if (!step.done) return null;
        const x = index % 2 ? 300 : 44;
        const previousX = index % 2 ? 44 : 300;
        const y = index * 112 + 56;
        const segment = `M ${previousX} ${y - 112} C ${previousX} ${y - 56}, ${x} ${y - 56}, ${x} ${y}`;
        return <Path key={step.id} d={segment} fill="none" stroke={theme.orange} strokeWidth="3" />;
      })}
    </Svg>
    {reversed.map((step, index) => <StepNode key={step.id} step={{ ...step,
      title: step.title }} index={index} current={steps.findIndex(s => s.id === step.id) === current}
      language={language} lessons={lessonCount(lessons, step.id)} onPress={() => onSelect(step)} />)}
  </View>;
}
function lessonCount(lessons: Map<string, LessonState[]> | null, stepId: string): number | null {
  const states = lessons?.get(stepId);
  if (!states || states.every(state => state === 'locked')) return null;
  return finishedCount(states);
}
/** Lesson states of every step; null while the quiz isn't set up on the database. */
function useStepLessons(steps: Step[] | undefined, quiz: AppData['quiz'] | undefined) {
  return useMemo(() => {
    if (!steps || !quiz) return null;
    const progress = lessonProgress(quiz);
    return new Map(steps.map(step => [step.id, stepLessons(step, steps, quiz, progress)]));
  }, [steps, quiz]);
}
export default function MapScreen() {
  const { data, t, language, toggleStep, error: refreshFailed, refresh } = useApp();
  const insets = useSafeAreaInsets();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // iOS can't show a new screen while the sheet's modal is still sliding away (the tap did nothing):
  // close the sheet first and navigate once it is gone
  const pendingRoute = useRef<string | null>(null);
  const openFromSheet = (route: string) => {
    if (Platform.OS === 'ios') {
      pendingRoute.current = route;
      setSelectedId(null);
    } else {
      setSelectedId(null);
      router.push(route as never);
    }
  };
  const [mapWidth, setMapWidth] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const scroll = useRef<React.ElementRef<typeof ScrollView>>(null);
  const current = data?.steps.findIndex(step => !step.done) ?? -1;
  const selected = data?.steps.find(step => step.id === selectedId);
  const lessons = useStepLessons(data?.steps, data?.quiz);
  const stepCount = data?.steps.length ?? 0;
  useEffect(() => {
    if (!stepCount) return;
    const index = current < 0 ? 0 : stepCount - 1 - current;
    const timer = setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, index * 112 - 80), animated: false }), 100);
    return () => clearTimeout(timer);
  }, [current, stepCount, data?.path?.id]);
  if (!data) return null;
  const selectedTheme = careerTheme(data.path?.dream ?? '');
  const mapHeight = 98 + data.steps.length * 112;
  async function toggle() {
    if (!selected) return;
    setBusy(true);
    setError(false);
    try { await toggleStep(selected.id, !selected.done); } catch { setError(true); } finally { setBusy(false); }
  }
  return <>
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16, gap: 16 }}>
      <StatusPill />
      {refreshFailed && <Card><Text accessibilityRole="alert" style={styles.text}>{t('error')}</Text>
        <Action secondary label={t('retry')} onPress={() => void refresh()} /></Card>}
      <View style={styles.row}><Mark /><View style={{ flex: 1 }}><Text style={styles.heading}>OneForAll</Text>
        {data.path && <Text style={styles.muted}>{data.path.dream}</Text>}</View><NotificationBell /></View>
      <InternshipsMapCard />
      </View>
    <ScrollView ref={scroll} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 20, flexGrow: 1 }}>
      {!data.path ? <Card><Mark size={44} /><Text style={styles.text}>{t('noPath')}</Text>
        <Action label={t('createPath')} onPress={() => router.push('/path')} /></Card> :
        <View onLayout={event => setMapWidth(event.nativeEvent.layout.width)}
          style={{ borderRadius: 20, overflow: 'hidden', minHeight: mapHeight }}>
          {mapWidth > 0 && <MapBackdrop theme={selectedTheme} width={mapWidth} height={mapHeight} />}
          <View style={{ height: 98, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="trophy" size={32} color={theme.brand} />
            <Text style={styles.title}>{language === 'bg' ? 'Мечтаната работа' : 'Dream job'}</Text>
          </View>
          <MapRoute steps={data.steps} current={current} onSelect={step => { setError(false); setSelectedId(step.id); }}
            language={language} lessons={lessons} />
        </View>}
    </ScrollView>
    </View>
    <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelectedId(null)}
      onDismiss={() => {
        const route = pendingRoute.current;
        pendingRoute.current = null;
        if (route) router.push(route as never);
      }}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0006' }}>
        <Pressable accessible={false} focusable={false} onPress={() => setSelectedId(null)}
          style={{ flex: 1 }} />
        <View style={{ maxHeight: '92%', backgroundColor: theme.card, borderTopLeftRadius: 24,
          borderTopRightRadius: 24, overflow: 'hidden' }}>
          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: Math.max(24, insets.bottom), gap: 14 }}>
            <View style={styles.row}>
              <Text accessibilityRole="header" style={{ ...styles.title, flex: 1 }}>{selected?.title}</Text>
              <CloseButton label={language === 'bg' ? 'Затвори' : 'Close'} onPress={() => setSelectedId(null)} />
            </View>
            <Text style={styles.text}>{selected?.description}</Text>
            {selected && <MapLessons lessons={lessons?.get(selected.id) ?? null}
              stepLocked={selected.position > currentPosition(data.steps)}
              onOpen={lessonNo => openFromSheet(`/lesson/${selected.id}/${lessonNo}`)} />}
            {error && <Text accessibilityRole="alert" style={{ ...styles.text, color: theme.danger }}>{t('error')}</Text>}
            <Action label={t(selected?.done ? 'undo' : 'markDone')} disabled={busy} onPress={() => void toggle()} />
            <Action secondary label={language === 'bg' ? 'Запиши постижение' : 'Log an achievement'}
              onPress={() => {
                const stepId = selected?.id;
                openFromSheet(stepId ? `/log/new?step=${stepId}` : '/log/new');
              }} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  </>;
}
