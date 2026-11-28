import { router, Stack, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { styles } from '@/components';
import { Ionicons } from '@/components/icons';
import { useApp } from '@/lib/app-context';
import { careerTheme } from '@/lib/career';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { QuizIcon } from './icons';
import { useHeartClock } from './useHeartClock';
import {
  BigButton, CloseButton, FeedbackPanel, HeartCounter, IconBadge, KindLabel, OptionButton, ProgressTrack, Prompt,
  Spinner, type OptionLook, type Verdict,
} from './parts';
import { OutOfHearts, Results } from './Results';
import { LESSONS_PER_STEP } from './rules';
import { type QuizStrings, strings } from './strings';
import { useLesson } from './useLesson';

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

function QuitDialog({ visible, s, onKeep, onQuit }: {
  visible: boolean; s: QuizStrings; onKeep: () => void; onQuit: () => void;
}) {
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onKeep}>
    <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#2e2a4066' }}>
      {/* tapping outside keeps the lesson going; the buttons below are the accessible way */}
      <Pressable accessible={false} focusable={false} onPress={onKeep}
        style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} />
      <View accessibilityViewIsModal
        style={{ backgroundColor: theme.card, borderRadius: 22, padding: 22, gap: 12 }}>
        <Text accessibilityRole="header" style={styles.title}>{s.quitTitle}</Text>
        <Text style={styles.text}>{s.quitBody}</Text>
        <View style={{ gap: 8, marginTop: 6 }}>
          <BigButton label={s.quitKeep} onPress={onKeep} />
          <Pressable accessibilityRole="button" accessibilityLabel={s.quitConfirm} onPress={onQuit}
            style={({ pressed }) => ({
              minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
              backgroundColor: pressed ? theme.dangerBg : 'transparent',
            })}>
            <Text style={{ fontFamily: 'Onest_700Bold', fontSize: 16, color: theme.danger }}>{s.quitConfirm}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  </Modal>;
}

/** Calm full-screen states: preparing the lesson, or why it can't be opened. */
function Notice({ icon, title, body, children }: {
  icon: React.ReactNode; title: string; body?: string; children?: React.ReactNode;
}) {
  return <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center',
    padding: 28, gap: 14 }}>
    {icon}
    <Text accessibilityRole="header" style={{ ...styles.title, fontSize: 21, textAlign: 'center' }}>{title}</Text>
    {!!body && <Text style={{ ...styles.text, textAlign: 'center', lineHeight: 21 }}>{body}</Text>}
    {children}
  </ScrollView>;
}

/** While the AI writes the first lesson (3-15 s): a short line that changes, so the wait feels deliberate. */
function PreparingLine({ lines }: { lines: readonly string[] }) {
  const [at, setAt] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setAt(value => Math.min(value + 1, lines.length - 1)), 2400);
    return () => clearInterval(timer);
  }, [lines]);
  return <Text accessibilityLiveRegion="polite"
    style={{ fontFamily: 'Onest_600SemiBold', fontSize: 14, color: theme.brand, textAlign: 'center' }}>
    {lines[at]}
  </Text>;
}

function optionLook(index: number, selected: number | null, answer: number, checked: boolean): OptionLook {
  if (!checked) return index === selected ? 'selected' : 'idle';
  if (index === answer) return 'right';
  if (index === selected) return 'wrong';
  return 'faded';
}

function Lesson({ stepId, lessonNo }: { stepId: string; lessonNo: number }) {
  const { data } = useApp();
  const s = useFeatureStrings(strings);
  const insets = useSafeAreaInsets();
  const lesson = useLesson(stepId, lessonNo);
  const { phase, question, index, total, selected, checked, correct, hearts } = lesson;
  const [quitOpen, setQuitOpen] = useState(false);
  const [quitting, setQuitting] = useState(false);
  const pending = useRef<(() => void) | null>(null);
  const stored = data?.quiz?.hearts;
  const row = phase.name === 'done' && stored === phase.previousRow ? phase.heartRow : stored;
  const clock = useHeartClock(phase.name === 'failed' ? phase.heartRow : row);

  const saving = phase.name === 'saving';
  const guarded = phase.name === 'playing' && !quitting;
  const allowLeave = usePreventRemove(saving || guarded, ({ repeat }) => {
    if (saving) return;
    pending.current = repeat;
    setQuitOpen(true);
  });

  function close() {
    if (guarded) setQuitOpen(true);
    else leave();
  }
  function keep() {
    pending.current = null;
    setQuitOpen(false);
  }
  function quit() {
    setQuitting(true);
    setQuitOpen(false);
    const repeat = pending.current;
    pending.current = null;
    if (repeat) {
      repeat();
    } else {
      allowLeave();
      leave();
    }
  }
  function nextLesson() {
    router.replace(`/lesson/${stepId}/${lessonNo + 1}`);
  }

  const career = careerTheme(data?.path?.dream ?? '');
  const stepTitle = data?.steps.find(step => step.id === stepId)?.title ?? '';
  const progress = total > 0 ? (index + (checked ? 1 : 0)) / total : 0;
  const playing = phase.name === 'playing' && question !== null;
  const verdict: Verdict = !checked ? 'open' : correct ? 'right' : 'wrong';
  let body: React.ReactNode;
  if (phase.name === 'loading') {
    body = <Notice icon={<Spinner />} title={s.preparing} body={s.preparingBody}>
      <PreparingLine lines={s.preparingSteps} />
    </Notice>;
  } else if (phase.name === 'failed') {
    const noHearts = phase.heartRow !== null;
    const title = noHearts ? (clock.hearts ? s.heartReady : s.outTitle) : s.unavailable;
    const message = noHearts ? (clock.hearts ? undefined : s.noHearts(clock.minutes)) : phase.message;
    body = <Notice title={title} body={message}
      icon={<IconBadge background={noHearts ? theme.dangerBg : theme.lavender}>
        {noHearts ? <Ionicons name="heart-outline" size={40} color={theme.danger} />
          : <QuizIcon name="lock" size={36} color={theme.violet} />}
      </IconBadge>}>
      <View style={{ alignSelf: 'stretch', gap: 8, marginTop: 8 }}>
        {(!noHearts || clock.hearts > 0) && <BigButton label={s.retry} onPress={() => void lesson.retryStart()} />}
        <BigButton label={s.back} tone={noHearts ? 'brand' : 'outline'} onPress={leave} />
      </View>
    </Notice>;
  } else if (phase.name === 'saving') {
    body = <Notice icon={<Spinner />} title={s.saving} />;
  } else if (phase.name === 'saveFailed') {
    body = <Notice title={s.saveError} body={phase.message === s.saveError ? undefined : phase.message}
      icon={<IconBadge background={theme.dangerBg}>
        <QuizIcon name="close" size={36} color={theme.danger} />
      </IconBadge>}>
      <View style={{ alignSelf: 'stretch', gap: 8, marginTop: 8 }}>
        <Text style={{ ...styles.muted, textAlign: 'center' }}>{s.checkMap}</Text>
        <BigButton label={s.toMap} onPress={leave} />
      </View>
    </Notice>;
  } else if (phase.name === 'done' && phase.result.hearts === 0) {
    body = <OutOfHearts s={s} bottomInset={insets.bottom} minutes={clock.hearts ? 0 : clock.minutes}
      result={phase.result} onMap={leave} />;
  } else if (phase.name === 'done') {
    body = <Results result={phase.result} career={career} replay={phase.replay} hasNext={lessonNo < LESSONS_PER_STEP}
      subtitle={stepTitle ? `${s.lesson(lessonNo)} · ${stepTitle}` : s.lesson(lessonNo)}
      bottomInset={insets.bottom} s={s} onNext={nextLesson} onMap={leave} />;
  } else if (playing && question) {
    const trueFalse = question.kind === 'truefalse';
    body = <>
      <ScrollView key={index} contentContainerStyle={{ padding: 20, paddingTop: 12, gap: 18 }}>
        <View style={{ ...styles.row, flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <KindLabel>{s.kind[question.kind]}</KindLabel>
          <Text style={styles.muted}>{s.question(index + 1, total)}</Text>
        </View>
        <Prompt question={question} chosen={selected} verdict={verdict} s={s} />
        <View accessibilityRole="radiogroup" style={{ gap: 12, flexDirection: trueFalse ? 'row' : 'column' }}>
          {question.options.map((option, optionIndex) => <OptionButton key={optionIndex} label={option}
            marker={trueFalse ? undefined : s.markers[optionIndex]} compact={trueFalse}
            selected={optionIndex === selected} look={optionLook(optionIndex, selected, question.answer, checked)}
            disabled={checked} onPress={() => lesson.choose(optionIndex)} />)}
        </View>
      </ScrollView>
      {checked ? <FeedbackPanel right={correct} answer={question.options[question.answer]}
        explain={question.explain} bottomInset={insets.bottom} s={s} onContinue={lesson.proceed} /> :
        <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 16) + 4,
          borderTopWidth: 1, borderColor: theme.border, backgroundColor: theme.background }}>
          <BigButton label={s.check} disabled={selected === null} onPress={lesson.check} />
        </View>}
    </>;
  }

  const showBar = phase.name === 'playing';
  return <View style={{ flex: 1, backgroundColor: theme.background, overflow: 'hidden' }}>
    <Stack.Screen options={{ headerShown: false, gestureEnabled: false, title: s.lesson(lessonNo) }} />
    <View style={{ ...styles.row, gap: 12, paddingHorizontal: 12, paddingTop: insets.top + 8, paddingBottom: 6,
      minHeight: 56 }}>
      {saving ? <View style={{ width: 44 }} /> : <CloseButton label={s.close} onPress={close} />}
      {showBar ? <ProgressTrack value={progress} label={s.question(Math.min(index + 1, Math.max(total, 1)),
        Math.max(total, 1))} /> : <View style={{ flex: 1 }} />}
      {phase.name === 'playing' && <HeartCounter hearts={hearts} label={s.hearts(hearts)} />}
    </View>
    {body}
    <QuitDialog visible={quitOpen} s={s} onKeep={keep} onQuit={quit} />
  </View>;
}

/** Route /lesson/<stepId>/<lessonNo>: one lesson of a path step, full screen. */
export default function LessonScreen() {
  const { language, session } = useApp();
  const params = useLocalSearchParams<{ stepId: string; lessonNo: string }>();
  const stepId = String(params.stepId ?? '');
  // anything malformed goes to the server as 0, which refuses it with its "not available" message
  const parsed = Number(params.lessonNo);
  const lessonNo = Number.isInteger(parsed) ? parsed : 0;
  // a new key per lesson, so "Next lesson" starts from a clean state
  return <Lesson key={`${session?.user.id}/${language}/${stepId}/${lessonNo}`} stepId={stepId} lessonNo={lessonNo} />;
}
