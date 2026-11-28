import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Action, styles } from '@/components';
import { QuizIcon } from '@/features/quiz/icons';
import { XP_PER_CORRECT } from '@/features/quiz/rules';
import { useApp } from '@/lib/app-context';
import { theme } from '@/theme';
import type { LearnWorld } from './learn-map';
import type { LearnMapStrings } from './learn-strings';
import type { World } from './model';
import type { MapStrings } from './strings';
import { Stars } from './TrailStop';

type Anchor = { s: MapStrings; x: number; motion: boolean; onClose: () => void; onMeasure: (height: number) => void };

function Callout({ title, s, x, onClose, onMeasure, motion, children }: Anchor & { title: string; children: ReactNode }) {
  const entrance = useRef(new Animated.Value(motion ? 0 : 1)).current;
  useEffect(() => {
    if (!motion) {
      entrance.setValue(1);
      return;
    }
    const animation = Animated.timing(entrance, {
      toValue: 1, duration: 150, isInteraction: false, useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [entrance, motion]);
  return <Animated.View pointerEvents="box-none" onLayout={e => onMeasure(e.nativeEvent.layout.height)} style={[detail.space, {
    opacity: entrance.interpolate({ inputRange: [0, 1], outputRange: [0.78, 1] }),
    transform: [{ translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [4, 0] }) }],
  }]}>
    <View style={[detail.tip, { left: x - 7 }]} />
    <View style={detail.card}>
      <View style={detail.head}>
        <Text accessibilityRole="header" style={[styles.title, { flex: 1 }]}>{title}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={s.closeDetails} onPress={onClose} style={detail.close}>
          <QuizIcon name="close" size={18} color={theme.text} />
        </Pressable>
      </View>
      {children}
    </View>
  </Animated.View>;
}

export function LessonDetails({ world, index, ...anchor }: Anchor & { world: World; index: number }) {
  const { s } = anchor;
  const lesson = world.lessons[index];
  const { state, best } = lesson;
  const playable = state !== 'locked' && state !== 'soon';
  const reason = world.locked ? s.lockedStage : s.lockedLesson(index);
  function openLesson() {
    anchor.onClose();
    router.push({ pathname: '/lesson/[stepId]/[lessonNo]',
      params: { stepId: world.step.id, lessonNo: String(lesson.number) } });
  }
  return <Callout {...anchor} title={`${s.lesson(lesson.number)} · ${s.focuses[index]}`}>
    {state === 'done' && best
      ? <View accessible accessibilityLabel={`${s.starsLabel(lesson.stars)}, ${s.bestScore} ${best.correct}/${best.total}`}
          style={detail.score}><Stars count={lesson.stars} />
          <Text style={styles.text}>{s.bestScore} · {best.correct}/{best.total}</Text></View>
      : <Text style={styles.text}>{playable ? s.notStarted : state === 'locked' ? reason : s.soonBody}</Text>}
    {playable && <>
      <Action label={state === 'done' ? s.replay : s.start} onPress={openLesson} />
      <Text style={[styles.muted, { textAlign: 'center' }]}>{s.xpHint(XP_PER_CORRECT)}</Text>
    </>}
  </Callout>;
}

export function LearnStopDetails({ world, index, learnS, ...anchor }: Anchor & {
  world: LearnWorld; index: number; learnS: LearnMapStrings;
}) {
  const lesson = world.lessons[index];
  const { chapter, step, milestone } = world;
  const context = `${chapter.title} › ${step.title}`;
  if (lesson) {
    const locked = lesson.state === 'locked';
    const done = lesson.state === 'done';
    return <Callout {...anchor} title={lesson.title}>
      <Text style={styles.muted}>{context}</Text>
      {done && <View accessible style={detail.score}
        accessibilityLabel={[anchor.s.starsLabel(lesson.stars), lesson.perfect && learnS.perfect].filter(Boolean).join(' ')}>
        <Stars count={lesson.stars} />
        {lesson.perfect && <Text style={detail.gold}>{learnS.perfect}</Text>}
      </View>}
      {locked
        ? <Text style={styles.text}>{lesson.prerequisiteTitle
          ? learnS.lockedLesson(lesson.prerequisiteTitle) : learnS.lockedPath}</Text>
        : <Action label={done ? learnS.replay : lesson.read ? learnS.continue : learnS.start} onPress={() => {
          anchor.onClose();
          router.push(`/learn/${lesson.id}`);
        }} />}
    </Callout>;
  }

  if (milestone.kind === 'step') {
    const done = milestone.state === 'done';
    return <Callout {...anchor} title={done ? learnS.stepComplete : learnS.stepMilestone}>
      <Text style={done ? detail.gold : styles.muted}>{context}</Text>
      {!done && <Text style={styles.text}>{world.lessons.length ? learnS.stepPending : learnS.stepEmpty}</Text>}
    </Callout>;
  }
  return <Callout {...anchor} title={learnS.interview}>
    <Text style={styles.muted}>{chapter.title}</Text>
    <Text accessibilityLiveRegion="polite" style={milestone.state === 'passed' ? detail.gold : styles.text}>
      {milestone.state === 'passed' ? learnS.interviewPassed
        : milestone.state === 'ready' ? learnS.interviewReady : learnS.interviewLocked}
    </Text>
    <Action label={learnS.openInterview} secondary={milestone.state !== 'ready'} onPress={() => {
      anchor.onClose();
      router.push(`/learn/interview/${chapter.id}`);
    }} />
  </Callout>;
}

// Stay mounted for this stage while its callout is closed, so reopening during a write shares its pending state.
export function MilestoneDetails({ world, expanded, ...anchor }: Anchor & { world: World; expanded: boolean }) {
  const { t, toggleStep } = useApp();
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { step } = world;
  if (!expanded) return null;

  async function toggle() {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setFailed(false);
    try {
      await toggleStep(step.id, !step.done);
    } catch {
      setFailed(true);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  function log() {
    anchor.onClose();
    router.push({ pathname: '/log/new', params: { step: step.id } });
  }
  return <Callout {...anchor} title={step.title}>
    {!!step.description && <Text style={styles.text}>{step.description}</Text>}
    {failed && <Text accessibilityRole="alert" style={[styles.text, { color: theme.danger }]}>{t('error')}</Text>}
    <Action label={t(step.done ? 'undo' : 'markDone')} disabled={busy} onPress={() => void toggle()} />
    <Action secondary label={anchor.s.log} onPress={log} />
  </Callout>;
}

const detail = StyleSheet.create({
  space: { paddingHorizontal: 20, paddingBottom: 16 },
  card: { padding: 16, borderRadius: 18, borderWidth: 1, borderColor: theme.silver,
    backgroundColor: theme.card, gap: 8, shadowColor: theme.ink, shadowRadius: 8, shadowOpacity: 0.10,
    shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  tip: { position: 'absolute', top: -6, width: 14, height: 14, zIndex: 1, backgroundColor: theme.card,
    borderTopWidth: 1, borderLeftWidth: 1, borderColor: theme.silver, transform: [{ rotate: '45deg' }] },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: -6, marginRight: -8 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  score: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  gold: { ...styles.bold, color: theme.goldInk },
});
