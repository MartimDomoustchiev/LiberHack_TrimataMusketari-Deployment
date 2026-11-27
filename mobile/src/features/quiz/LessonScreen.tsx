import { router, Stack, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { styles } from '@/components';
import { Ionicons } from '@/components/icons';
import { useApp } from '@/lib/app-context';
import { careerTheme } from '@/lib/career';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { QuizIcon } from './icons';
import { heartsNow, stepLessons } from './model';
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

function optionLook(index: number, selected: number | null, answer: number, checked: boolean): OptionLook {
  if (!checked) return index === selected ? 'selected' : 'idle';
  if (index === answer) return 'right';
  if (index === selected) return 'wrong';
  return 'faded';
}

function Lesson({ stepId, lessonNo }: { stepId: string; lessonNo: number }) {
  const { data, language } = useApp();
  const s = useFeatureStrings(strings);
  const insets = useSafeAreaInsets();
  const lesson = useLesson(stepId, lessonNo);
  const { phase, question, index, total, selected, checked, correct, hearts } = lesson;
  const [quitOpen, setQuitOpen] = useState(false);
  const [quitting, setQuitting] = useState(false);
  const pending = useRef<(() => void) | null>(null);
  // whether this lesson was already finished before (the server then gives half the XP)
  const [replay] = useState(() => {
    const step = data?.steps.find(item => item.id === stepId);
    if (!step || !data?.quiz) return false;
    const state = stepLessons(step, data.steps, data.quiz)[lessonNo - 1];
    return state === 'done' || state === 'perfect';
  });

  // mid-lesson, leaving (back button, swipe, the close button) asks first
  const guarded = phase.name === 'playing' && !quitting;
  const allowLeave = usePreventRemove(guarded, ({ repeat }) => {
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
  const outOfHearts = (phase.name === 'saving' || phase.name === 'saveFailed' || phase.name === 'done')
    && phase.outOfHearts;

  let body: React.ReactNode;
  if (phase.name === 'loading') {
    body = <Notice icon={<Spinner />} title={s.preparing} body={s.preparingBody} />;
  } else if (phase.name === 'failed') {
    const noHearts = heartsNow(data?.quiz) <= 0;
    body = <Notice title={s.unavailable} body={phase.message}
      icon={<IconBadge background={noHearts ? theme.dangerBg : theme.lavender}>
        {noHearts ? <Ionicons name="heart-outline" size={40} color={theme.danger} />
          : <QuizIcon name="lock" size={36} color={theme.violet} />}
      </IconBadge>}>
      <View style={{ alignSelf: 'stretch', gap: 8, marginTop: 8 }}>
        {!noHearts && <BigButton label={s.retry} onPress={() => void lesson.retryStart()} />}
        <BigButton label={s.back} tone={noHearts ? 'brand' : 'outline'} onPress={leave} />
      </View>
    </Notice>;
  } else if (outOfHearts) {
    body = <OutOfHearts s={s} bottomInset={insets.bottom}
      result={phase.name === 'done' ? phase.result : null} saving={phase.name === 'saving'}
      error={phase.name === 'saveFailed' ? phase.message : null}
      onRetry={lesson.retrySave} onMap={leave} />;
  } else if (phase.name === 'saving') {
    body = <Notice icon={<Spinner />} title={s.saving} />;
  } else if (phase.name === 'saveFailed') {
    body = <Notice title={s.saveError} body={phase.message}
      icon={<IconBadge background={theme.dangerBg}>
        <QuizIcon name="close" size={36} color={theme.danger} />
      </IconBadge>}>
      <View style={{ alignSelf: 'stretch', gap: 8, marginTop: 8 }}>
        <BigButton label={s.retry} onPress={lesson.retrySave} />
        <BigButton label={s.toMap} tone="outline" onPress={leave} />
      </View>
    </Notice>;
  } else if (phase.name === 'done') {
    body = <Results result={phase.result} career={career} replay={replay} hasNext={lessonNo < LESSONS_PER_STEP}
      subtitle={stepTitle ? `${s.lesson(lessonNo)} · ${stepTitle}` : s.lesson(lessonNo)}
      bottomInset={insets.bottom} s={s} onNext={nextLesson} onMap={leave} />;
  } else if (playing && question) {
    const trueFalse = question.kind === 'truefalse';
    body = <>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 12, gap: 20 }}>
        <KindLabel>{s.kind[question.kind]}</KindLabel>
        <Prompt question={question} chosen={selected} verdict={verdict} s={s} />
        <View accessibilityRole="radiogroup" style={{ gap: 12, flexDirection: trueFalse ? 'row' : 'column' }}>
          {question.options.map((option, optionIndex) => <OptionButton key={optionIndex} label={option}
            marker={trueFalse ? undefined : s.markers[optionIndex]} compact={trueFalse}
            look={optionLook(optionIndex, selected, question.answer, checked)} disabled={checked}
            onPress={() => lesson.choose(optionIndex)} />)}
        </View>
      </ScrollView>
      {checked ? <FeedbackPanel key={index} right={correct} answer={question.options[question.answer]}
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
      <CloseButton label={s.close} onPress={close} />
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
  const params = useLocalSearchParams<{ stepId: string; lessonNo: string }>();
  const stepId = String(params.stepId ?? '');
  // anything malformed goes to the server as 0, which refuses it with its "not available" message
  const parsed = Number(params.lessonNo);
  const lessonNo = Number.isInteger(parsed) ? parsed : 0;
  // a new key per lesson, so "Next lesson" starts from a clean state
  return <Lesson key={`${stepId}/${lessonNo}`} stepId={stepId} lessonNo={lessonNo} />;
}
