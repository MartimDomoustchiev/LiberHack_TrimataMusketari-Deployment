import { router, Stack, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Mascot, styles } from '@/components';
import { Ionicons } from '@/components/icons';
import { useApp } from '@/lib/app-context';
import { careerTheme } from '@/lib/career';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { learnMapStrings } from '../map/learn-strings';
import { scoreStars } from '../map/model';
import { strings as mapStrings } from '../map/strings';
import { useMapMotion } from '../map/useMapMotion';
import { GOLD, GOLD_INK, GOLD_SOFT, QuizIcon } from '../quiz/icons';
import {
  BigButton, CloseButton, FeedbackPanel, IconBadge, KindLabel, OptionButton, ProgressTrack, Prompt, Spinner, useCountUp,
  type OptionLook, type Verdict,
} from '../quiz/parts';
import { strings as quizStrings } from '../quiz/strings';
import { wrongAnswerFeedback } from './feedback';
import { completionAfterAttempt } from './lesson-completion';
import type { LessonQuestion, LessonSection, MentorNote } from './model';
import { paragraphs } from './model';
import { Notice, PreparingLine, QuitDialog } from './parts';
import { ResultStars } from './ResultStars';
import { ReviewTestButton } from './review/ReviewScreen';
import { strings, type LearnStrings } from './strings';
import { TutorButton } from './tutor/TutorSheet';
import { useLearnLesson, type Mentor } from './useLearnLesson';
import { VoiceBar } from './voice/VoiceBar';

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

function optionLook(index: number, selected: number | null, answer: number, checked: boolean): OptionLook {
  if (!checked) return index === selected ? 'selected' : 'idle';
  if (index === answer) return 'right';
  if (index === selected) return 'wrong';
  return 'faded';
}

function Stat({ icon, value, label, accessibilityLabel }: {
  icon: React.ReactNode; value: string; label: string; accessibilityLabel: string;
}) {
  return <View accessible accessibilityLabel={accessibilityLabel} style={{
    flex: 1, alignItems: 'center', gap: 4, paddingVertical: 14, paddingHorizontal: 6, borderRadius: 16,
    borderWidth: 1, borderColor: theme.border, backgroundColor: theme.card,
  }}>
    {icon}
    <Text style={{ fontFamily: 'Onest_700Bold', fontSize: 22, color: theme.ink }}>{value}</Text>
    <Text style={{ ...styles.muted, fontSize: 12, textAlign: 'center' }}>{label}</Text>
  </View>;
}

function Bullets({ title, items, color }: { title: string; items: string[]; color: string }) {
  if (items.length === 0) return null;
  return <View style={{ gap: 4 }}>
    <Text accessibilityRole="header" style={{ ...styles.bold, color }}>{title}</Text>
    {items.map((item, index) => <Text key={index} style={{ ...styles.text, lineHeight: 21 }}>• {item}</Text>)}
  </View>;
}

function WrongAnswerDetails({ question, selected, sections, s }: {
  question: LessonQuestion; selected: number; sections: readonly LessonSection[]; s: LearnStrings;
}) {
  const { wrongReason, rightReason, reminder } = wrongAnswerFeedback(question, selected, sections);
  if (!wrongReason && !rightReason && !reminder) return null;

  return <View style={{ gap: 10, padding: 12, borderRadius: 14, borderWidth: 1,
    borderColor: theme.border, backgroundColor: theme.card }}>
    {!!wrongReason && <View style={{ gap: 4 }}>
      <Text accessibilityRole="header" style={{ ...styles.bold, color: theme.danger }}>
        {s.whyNot(question.options[selected])}
      </Text>
      <Text style={{ ...styles.text, lineHeight: 21 }}>{wrongReason}</Text>
    </View>}
    {!!rightReason && <View style={{ gap: 4 }}>
      <Text accessibilityRole="header" style={{ ...styles.bold, color: theme.success }}>
        {s.whyRight(question.options[question.answer])}
      </Text>
      <Text style={{ ...styles.text, lineHeight: 21 }}>{rightReason}</Text>
    </View>}
    {!!reminder && <View style={{ gap: 4 }}>
      <Text accessibilityRole="header" style={styles.bold}>{s.cardReminder}</Text>
      <Text style={{ ...styles.text, lineHeight: 21 }}>{reminder}</Text>
    </View>}
  </View>;
}

function MentorBody({ note, s }: { note: MentorNote; s: LearnStrings }) {
  return <>
    <Text style={{ ...styles.text, lineHeight: 22 }}>{note.summary}</Text>
    <Bullets title={s.mentorStrengths} items={note.strengths} color={theme.success} />
    <Bullets title={s.mentorWeak} items={note.weakConcepts} color={theme.brand} />
    {!!note.nextAction && <Text style={{ ...styles.text, lineHeight: 22 }}>
      <Text style={styles.bold}>{s.mentorNext}: </Text>{note.nextAction}
    </Text>}
  </>;
}

/** The mentor's note on the attempt (the website's AI mentor). It arrives after the result; if it can't, nothing is shown. */
function MentorCard({ mentor, s }: { mentor: Mentor; s: LearnStrings }) {
  if (mentor.state === 'none') return null;
  return <View accessibilityLiveRegion="polite" style={{ gap: 10, padding: 16, borderRadius: 18, borderWidth: 1,
    borderColor: theme.border, backgroundColor: theme.card }}>
    <View style={{ ...styles.row, gap: 10 }}>
      <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
        backgroundColor: theme.lavender }}>
        <Ionicons name="school" size={20} color={theme.violet} />
      </View>
      <Text accessibilityRole="header" style={{ ...styles.title, flex: 1 }}>{s.mentorTitle}</Text>
    </View>
    {mentor.state === 'waiting'
      ? <View style={{ ...styles.row, gap: 10 }}>
        <ActivityIndicator color={theme.brand} />
        <Text style={{ ...styles.muted, flex: 1 }}>{s.mentorWaiting}</Text>
      </View>
      : <MentorBody note={mentor.note} s={s} />}
  </View>;
}

function Lesson({ lessonId }: { lessonId: string }) {
  const { data, language } = useApp();
  const s = useFeatureStrings(strings);
  const q = useFeatureStrings(quizStrings);
  const insets = useSafeAreaInsets();
  const player = useLearnLesson(lessonId);
  const { phase, lesson, mentor, question, index, total, selected, checked, correct } = player;
  const [quitOpen, setQuitOpen] = useState(false);
  const [quitting, setQuitting] = useState(false);
  const pending = useRef<(() => void) | null>(null);
  const motion = useMapMotion();
  const xp = useCountUp(motion === true && phase.name === 'done' ? phase.result.xp : 0);
  const [learnBeforeResult, setLearnBeforeResult] = useState(data?.learn);
  // Keep the pre-result snapshot even after the lesson refresh adds this attempt.
  if (phase.name !== 'done' && learnBeforeResult !== data?.learn) setLearnBeforeResult(data?.learn);
  const completion = useMemo(() => phase.name === 'done' && !phase.replay
    ? completionAfterAttempt(learnBeforeResult, lessonId) : null, [phase, learnBeforeResult, lessonId]);

  const saving = phase.name === 'saving';
  const guarded = phase.name === 'exercise' && !quitting;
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

  const career = careerTheme(data?.learn?.path.dream ?? data?.path?.dream ?? '');
  const next = lesson?.nextLessonId ?? null;
  const progress = total > 0 ? (index + (checked ? 1 : 0)) / total : 0;
  const verdict: Verdict = !checked ? 'open' : correct ? 'right' : 'wrong';
  const crumbs = lesson ? [lesson.chapterTitle, lesson.stepTitle].filter(Boolean).join(' › ') : '';
  let body: React.ReactNode;

  if (phase.name === 'loading') {
    body = <Notice icon={<Spinner />} title={s.preparing} body={s.preparingBody}>
      <PreparingLine lines={s.preparingSteps} />
    </Notice>;
  } else if (phase.name === 'failed') {
    const title = phase.reason === 'locked' ? s.lockedTitle : phase.reason === 'ai_busy' ? s.busyTitle
      : phase.reason === 'quota' ? s.quotaTitle : s.unavailable;
    // opening again can help for a busy AI or a slow network, never for a locked or missing lesson
    const canRetry = phase.reason === undefined || phase.reason === 'ai_busy' || phase.reason === 'not_ready';
    body = <Notice title={title} body={phase.message}
      icon={<IconBadge background={theme.lavender}><QuizIcon name="lock" size={36} color={theme.violet} /></IconBadge>}>
      <View style={{ alignSelf: 'stretch', gap: 8, marginTop: 8 }}>
        {canRetry && <BigButton label={s.retry} onPress={player.retryOpen} />}
        <BigButton label={s.back} tone={canRetry ? 'outline' : 'brand'} onPress={leave} />
      </View>
    </Notice>;
  } else if (phase.name === 'saving') {
    body = <Notice icon={<Spinner />} title={s.saving} />;
  } else if (phase.name === 'saveFailed') {
    body = <Notice title={s.saveError} body={phase.message === s.saveError ? undefined : phase.message}
      icon={<IconBadge background={theme.dangerBg}><QuizIcon name="close" size={36} color={theme.danger} /></IconBadge>}>
      <View style={{ alignSelf: 'stretch', gap: 8, marginTop: 8 }}>
        <Text style={{ ...styles.muted, textAlign: 'center' }}>{s.checkPath}</Text>
        <BigButton label={s.toPath} onPress={leave} />
      </View>
    </Notice>;
  } else if (phase.name === 'done' && lesson) {
    const { result, replay } = phase;
    const reward = learnMapStrings[language];
    const stars = scoreStars(result);
    const interviewChapterId = completion?.interviewChapterId;
    body = <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24, gap: 20 }}>
        <View style={{ alignItems: 'center', gap: 12 }}>
          <View style={{ width: 140, height: 140, borderRadius: 70, alignItems: 'center', justifyContent: 'center',
            backgroundColor: theme.lavender }}>
            <Mascot theme={career} size={116} />
          </View>
          <ResultStars key={result.attemptId} count={stars} label={mapStrings[language].starsLabel(stars)} motion={motion} />
          {result.perfect && <View style={{ ...styles.row, gap: 6, paddingHorizontal: 12, paddingVertical: 6,
            borderRadius: 14, backgroundColor: GOLD_SOFT, borderWidth: 1, borderColor: GOLD }}>
            <QuizIcon name="star" size={16} color={GOLD} filled />
            <Text style={{ fontFamily: 'Onest_700Bold', fontSize: 14, color: GOLD_INK }}>{q.perfect}</Text>
          </View>}
          <Text accessibilityRole="header" style={{ ...styles.heading, textAlign: 'center' }}>{s.doneTitle}</Text>
          <Text style={{ ...styles.text, textAlign: 'center' }}>{lesson.title}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Stat icon={<QuizIcon name="bolt" size={22} color={theme.orange} filled />}
            value={`+${motion === false ? result.xp : xp}`}
            label={q.xpEarned} accessibilityLabel={q.xpEarnedLabel(result.xp)} />
          <Stat icon={<QuizIcon name="target" size={22} color={theme.success} />}
            value={`${result.correct}/${result.total}`} label={q.correctLabel}
            accessibilityLabel={q.score(result.correct, result.total)} />
        </View>
        {lesson.recap && <View style={{ padding: 16, borderRadius: 18, borderWidth: 1,
          borderColor: theme.border, backgroundColor: theme.card }}>
          <Bullets title={s.recap} items={lesson.recap} color={theme.ink} />
        </View>}
        {completion?.stepComplete && <View style={{ gap: 6, borderRadius: 16, padding: 12, backgroundColor: GOLD_SOFT }}>
          <Text accessibilityLiveRegion="polite" style={{ ...styles.bold, color: GOLD_INK, textAlign: 'center' }}>
            {reward.stepComplete}
          </Text>
          {!!interviewChapterId && <>
            <Text style={{ ...styles.text, textAlign: 'center' }}>{reward.chapterComplete}</Text>
            <BigButton label={reward.takeInterview} onPress={() => router.push(`/learn/interview/${interviewChapterId}`)} />
          </>}
        </View>}
        {replay && <Text style={{ ...styles.muted, textAlign: 'center' }}>{s.replayNote}</Text>}
        <MentorCard mentor={mentor} s={s} />
      </ScrollView>
      <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 16) + 4, gap: 8 }}>
        <ReviewTestButton attemptId={result.attemptId} />
        {!!next && <BigButton label={s.nextLessonButton} onPress={() => router.replace(`/learn/${next}`)} />}
        <BigButton label={s.toPath} tone={next ? 'outline' : 'brand'} onPress={leave} />
      </View>
    </View>;
  } else if (phase.name === 'reading' && lesson) {
    body = <>
      <VoiceBar lesson={lesson} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 8, gap: 22 }}>
        <View style={{ gap: 6 }}>
          {!!crumbs && <Text style={styles.muted}>{crumbs}</Text>}
          <Text accessibilityRole="header" style={styles.heading}>{lesson.title}</Text>
        </View>
        {lesson.sections.map(section => <View key={section.id} style={{ gap: 8 }}>
          {!!section.heading && <Text accessibilityRole="header" style={styles.title}>{section.heading}</Text>}
          {paragraphs(section.body).map((paragraph, i) =>
            <Text key={i} style={{ ...styles.text, fontSize: 16, lineHeight: 24 }}>{paragraph}</Text>)}
        </View>)}
        {lesson.sources.length > 0 && <View style={{ gap: 6 }}>
          <Text accessibilityRole="header" style={styles.bold}>{s.sources}</Text>
          {lesson.sources.map((source, i) => <Pressable key={i} accessibilityRole="link" accessibilityLabel={source.title}
            onPress={() => void Linking.openURL(source.url).catch(() => {})} hitSlop={4}
            style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ ...styles.text, color: theme.brand, textDecorationLine: 'underline' }}>
              {source.title}{source.year ? ` (${source.year})` : ''}
            </Text>
          </Pressable>)}
        </View>}
      </ScrollView>
      <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 16) + 4,
        borderTopWidth: 1, borderColor: theme.border, backgroundColor: theme.background }}>
        <BigButton label={s.startExercise} onPress={player.startExercise} />
      </View>
    </>;
  } else if (phase.name === 'exercise' && question && lesson) {
    const trueFalse = question.kind === 'truefalse';
    body = <>
      <VoiceBar lesson={lesson} question={question} questionIndex={index} />
      <ScrollView key={index} contentContainerStyle={{ padding: 20, paddingTop: 12, gap: 18 }}>
        <View style={{ ...styles.row, flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <KindLabel>{q.kind[question.kind]}</KindLabel>
          <Text style={styles.muted}>{q.question(index + 1, total)}</Text>
        </View>
        <Prompt question={question} chosen={selected} verdict={verdict} s={q} />
        <View accessibilityRole="radiogroup" style={{ gap: 12, flexDirection: trueFalse ? 'row' : 'column' }}>
          {question.options.map((option, optionIndex) => <OptionButton key={optionIndex} label={option}
            marker={trueFalse ? undefined : q.markers[optionIndex]} compact={trueFalse}
            selected={optionIndex === selected} look={optionLook(optionIndex, selected, question.answer, checked)}
            disabled={checked} onPress={() => player.choose(optionIndex)} />)}
        </View>
      </ScrollView>
      {checked ? <FeedbackPanel right={correct} answer={question.options[question.answer]}
        explain={correct ? question.explain : ''} bottomInset={insets.bottom} s={q} onContinue={() => void player.proceed()}>
        {!correct && selected !== null &&
          <WrongAnswerDetails question={question} selected={selected} sections={lesson.sections} s={s} />}
      </FeedbackPanel> :
        <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 16) + 4,
          borderTopWidth: 1, borderColor: theme.border, backgroundColor: theme.background }}>
          <BigButton label={q.check} disabled={selected === null} onPress={player.check} />
        </View>}
    </>;
  }

  const showBar = phase.name === 'exercise';
  return <View style={{ flex: 1, backgroundColor: theme.background, overflow: 'hidden',
    paddingLeft: insets.left, paddingRight: insets.right }}>
    <Stack.Screen options={{ headerShown: false, gestureEnabled: false, title: s.lessonTitle }} />
    <View style={{ ...styles.row, gap: 12, paddingHorizontal: 12, paddingTop: insets.top + 8, paddingBottom: 6,
      minHeight: 56 }}>
      {saving ? <View style={{ width: 44 }} /> : <CloseButton label={q.close} onPress={close} />}
      {showBar ? <ProgressTrack value={progress} label={q.question(Math.min(index + 1, Math.max(total, 1)),
        Math.max(total, 1))} /> : <View style={{ flex: 1 }} />}
      {lesson && (phase.name === 'reading' || phase.name === 'exercise') && <TutorButton lessonId={lesson.id}
        screen={phase.name === 'exercise' ? { phase: 'exercise', questionId: question?.id, checked } : { phase: 'reading' }} />}
    </View>
    {body}
    <QuitDialog visible={quitOpen} s={q} onKeep={keep} onQuit={quit} />
  </View>;
}

/** Route /learn/<lessonId>: one v3 lesson, full screen. */
export default function LearnLessonScreen() {
  const { language, session } = useApp();
  const params = useLocalSearchParams<{ lessonId: string }>();
  const lessonId = String(params.lessonId ?? '');
  // a new key per lesson, so "Next lesson" starts from a clean state
  return <Lesson key={`${session?.user.id}/${language}/${lessonId}`} lessonId={lessonId} />;
}
