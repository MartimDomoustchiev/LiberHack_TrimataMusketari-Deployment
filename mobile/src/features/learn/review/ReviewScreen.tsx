import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Easing, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { QuizIcon } from '../../quiz/icons';
import {
  BigButton, CloseButton, IconBadge, KindLabel, NATIVE, OptionButton, ProgressTrack, Prompt, Spinner,
  type OptionLook, type Verdict,
} from '../../quiz/parts';
import { strings as quizStrings } from '../../quiz/strings';
import { Notice, PreparingLine } from '../parts';
import { reviewProgress, reviewScore, type QuestionState, type ReviewFeedback, type ReviewSummary } from './model';
import { strings, type ReviewStrings } from './strings';
import { useReviewTest, type Failure } from './useReviewTest';

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/** From the summary the learner is done with the exercise: back to the path, not to the exercise result below. */
function toPath() {
  router.dismissTo('/');
}

/** The button on the exercise result (LessonScreen) that opens this test. The server decides whether there is anything to review. */
export function ReviewTestButton({ attemptId }: { attemptId: string }) {
  const s = useFeatureStrings(strings);
  const opened = useRef(false);
  function open() {
    // a double tap would stack the test twice
    if (opened.current) return;
    opened.current = true;
    setTimeout(() => { opened.current = false; }, 800);
    router.push(`/learn/review/${attemptId}`);
  }
  return <BigButton label={s.openReview} tone="outline" onPress={open} />;
}

/** After "Check" only the chosen option is marked: the server never sends the right one, it asks a follow-up instead. */
function optionLook(index: number, selected: number | null, feedback: ReviewFeedback | null): OptionLook {
  if (!feedback) return index === selected ? 'selected' : 'idle';
  if (index !== feedback.chosen) return 'faded';
  return feedback.correct ? 'right' : 'wrong';
}

function Chip({ label, background, ink }: { label: string; background: string; ink: string }) {
  return <View style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: background }}>
    <Text style={{ fontFamily: 'Onest_600SemiBold', fontSize: 13, color: ink }}>{label}</Text>
  </View>;
}

function Recap({ text, s }: { text: string; s: ReviewStrings }) {
  return <View style={{ gap: 6, padding: 14, borderRadius: 16, backgroundColor: theme.softOrange }}>
    <Text accessibilityRole="header" style={{ ...styles.bold, color: theme.brand }}>{s.recap}</Text>
    <Text style={{ ...styles.text, lineHeight: 22, color: theme.ink }}>{text}</Text>
  </View>;
}

/**
 * Slides up after "Check", like the quiz's FeedbackPanel, but without "Correct answer: ...": the server does not send it.
 * A wrong answer is not red: it is a second look, and a follow-up question comes next.
 */
function ReviewFeedbackPanel({ feedback, followUpNext, bottomInset, s, onContinue }: {
  feedback: ReviewFeedback; followUpNext: boolean; bottomInset: number; s: ReviewStrings; onContinue: () => void;
}) {
  const slide = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(slide, {
      toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE,
    }).start();
  }, [slide]);
  const { correct, explanation } = feedback;
  const ink = correct ? theme.success : theme.goldInk;
  return <Animated.View accessibilityLiveRegion="assertive" style={{
    opacity: slide,
    transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [160, 0] }) }],
    backgroundColor: correct ? theme.successBg : theme.goldSoft, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    maxHeight: '60%', paddingHorizontal: 20, paddingTop: 16, paddingBottom: Math.max(bottomInset, 16) + 4, gap: 12,
  }}>
    <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: 10 }}>
      <View style={{ ...styles.row, gap: 12 }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: ink }}>
          <QuizIcon name={correct ? 'check' : 'target'} size={20} color="#fff" strokeWidth={2.6} />
        </View>
        <Text accessibilityRole="header" style={{ fontFamily: 'Onest_700Bold', fontSize: 21, color: ink, flex: 1 }}>
          {correct ? s.correct : s.incorrect}
        </Text>
      </View>
      {!!explanation.trim() && <Text style={{ ...styles.text, color: theme.ink, lineHeight: 21 }}>{explanation}</Text>}
      {followUpNext && <Text style={{ ...styles.bold, color: theme.ink }}>{s.followUpNext}</Text>}
    </ScrollView>
    <BigButton label={s.continue} tone={correct ? 'success' : 'brand'} onPress={onContinue} />
  </Animated.View>;
}

function ConceptList({ title, concepts, color }: { title: string; concepts: ReviewSummary['mastered']; color: string }) {
  if (concepts.length === 0) return null;
  return <View style={{ gap: 4 }}>
    <Text accessibilityRole="header" style={{ ...styles.bold, color }}>{title}</Text>
    {concepts.map(concept => <Text key={concept.tag} style={{ ...styles.text, lineHeight: 21 }}>• {concept.label}</Text>)}
  </View>;
}

function Summary({ summary, bottomInset, s }: { summary: ReviewSummary; bottomInset: number; s: ReviewStrings }) {
  const { mastered, total } = reviewScore(summary);
  return <View style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24, gap: 20 }}>
      <View style={{ alignItems: 'center', gap: 12 }}>
        <IconBadge background={summary.passed ? theme.successBg : theme.lavender}>
          <QuizIcon name={summary.passed ? 'check' : 'target'} size={40} color={summary.passed ? theme.success : theme.violet}
            strokeWidth={2.4} />
        </IconBadge>
        <Text accessibilityRole="header" style={{ ...styles.heading, textAlign: 'center' }}>
          {summary.passed ? s.passedTitle : s.completeTitle}
        </Text>
        <Text style={{ ...styles.text, textAlign: 'center' }}>{summary.passed ? s.passedBody : s.completeBody}</Text>
      </View>
      <View accessible accessibilityLabel={s.score(mastered, total)} style={{
        alignItems: 'center', gap: 4, paddingVertical: 14, paddingHorizontal: 6, borderRadius: 16, borderWidth: 1,
        borderColor: theme.border, backgroundColor: theme.card,
      }}>
        <Text style={{ fontFamily: 'Onest_700Bold', fontSize: 22, color: theme.ink }}>{`${mastered}/${total}`}</Text>
        <Text style={{ ...styles.muted, textAlign: 'center' }}>{s.scoreLabel}</Text>
      </View>
      <ConceptList title={s.mastered} concepts={summary.mastered} color={theme.success} />
      <ConceptList title={s.stillWeak} concepts={summary.stillWeak} color={theme.brand} />
    </ScrollView>
    <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: Math.max(bottomInset, 16) + 4 }}>
      <BigButton label={s.toPath} onPress={toPath} />
    </View>
  </View>;
}

/** The server's own words say what went wrong; the title only tells a missing review from one that did not load. */
function failureTitle(failure: Failure, s: ReviewStrings) {
  if (failure.reason === 'unavailable' || failure.reason === 'notFound') return s.unavailableTitle;
  if (failure.reason === 'preparing') return s.stillPreparingTitle;
  return s.failedTitle;
}

function Review({ attemptId }: { attemptId: string }) {
  const s = useFeatureStrings(strings);
  const q = useFeatureStrings(quizStrings);
  const insets = useSafeAreaInsets();
  const { phase, choose, check, proceed, retry } = useReviewTest(attemptId);
  const bottom = Math.max(insets.bottom, 16) + 4;
  let body: React.ReactNode;
  let bar: { value: number; label: string } | null = null;

  if (phase.name === 'loading') {
    body = <Notice icon={<Spinner />} title={s.preparing} body={s.preparingBody}>
      <PreparingLine lines={s.preparingSteps} />
    </Notice>;
  } else if (phase.name === 'failed') {
    const { failure } = phase;
    const canRetry = failure.recovery !== 'none';
    body = <Notice title={failureTitle(failure, s)} body={failure.message}
      icon={<IconBadge background={theme.dangerBg}><QuizIcon name="close" size={36} color={theme.danger} /></IconBadge>}>
      <View style={{ alignSelf: 'stretch', gap: 8, marginTop: 8 }}>
        {canRetry && <BigButton label={failure.recovery === 'reload' ? s.reload : s.retry} onPress={retry} />}
        <BigButton label={s.back} tone={canRetry ? 'outline' : 'brand'} onPress={leave} />
      </View>
    </Notice>;
  } else if (phase.name === 'clean') {
    body = <Notice title={s.cleanTitle} body={s.cleanBody}
      icon={<IconBadge background={theme.successBg}><QuizIcon name="check" size={40} color={theme.success} strokeWidth={2.4} /></IconBadge>}>
      <View style={{ alignSelf: 'stretch', marginTop: 8 }}>
        <BigButton label={s.toPath} onPress={toPath} />
      </View>
    </Notice>;
  } else if (phase.name === 'complete') {
    body = <Summary summary={phase.summary} bottomInset={insets.bottom} s={s} />;
  } else {
    const { state } = phase;
    const feedback = phase.name === 'feedback' ? phase.feedback : null;
    const checking = phase.name === 'question' && phase.checking;
    const selected = phase.name === 'question' ? phase.selected : feedback?.chosen ?? null;
    const { question, position, total } = state;
    const trueFalse = question.kind === 'truefalse';
    const verdict: Verdict = !feedback ? 'open' : feedback.correct ? 'right' : 'wrong';
    // a wrong first answer is followed by a second question on the same concept, at the same position
    const followUpNext = phase.name === 'feedback' && phase.next.status === 'question' && phase.next.isFollowUp
      && phase.next.position === position;
    bar = { value: reviewProgress(phase.name === 'feedback' ? phase.next : state), label: s.question(position, total) };
    body = <>
      <ScrollView key={question.id} contentContainerStyle={{ padding: 20, paddingTop: 12, gap: 18 }}>
        <View style={{ ...styles.row, flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <KindLabel>{s.kind[question.kind]}</KindLabel>
          <Text style={styles.muted}>{s.question(position, total)}</Text>
        </View>
        {(state.practice || state.isFollowUp) && <View style={{ ...styles.row, flexWrap: 'wrap' }}>
          {state.practice && <Chip label={s.practice} background={theme.lavender} ink={theme.violet} />}
          {state.isFollowUp && <Chip label={s.followUp} background={theme.goldSoft} ink={theme.goldInk} />}
        </View>}
        {!!question.recap.trim() && <Recap text={question.recap} s={s} />}
        {/* Prompt only reads the kind, the text and the options; the review has no answer to give it */}
        <Prompt question={{ kind: question.kind, prompt: question.prompt, options: question.options, answer: -1, explain: '' }}
          chosen={selected} verdict={verdict} s={q} />
        <View accessibilityRole="radiogroup" style={{ gap: 12, flexDirection: trueFalse ? 'row' : 'column' }}>
          {question.options.map((option, index) => <OptionButton key={index} label={option}
            marker={trueFalse ? undefined : q.markers[index]} compact={trueFalse}
            selected={index === selected} look={optionLook(index, selected, feedback)}
            disabled={feedback !== null || checking} onPress={() => choose(index)} />)}
        </View>
      </ScrollView>
      {feedback ? <ReviewFeedbackPanel feedback={feedback} followUpNext={followUpNext} bottomInset={insets.bottom} s={s}
        onContinue={proceed} /> :
        <View accessibilityLiveRegion="polite" style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: bottom,
          borderTopWidth: 1, borderColor: theme.border, backgroundColor: theme.background }}>
          <BigButton label={checking ? s.checking : s.check} disabled={selected === null || checking} onPress={check} />
        </View>}
    </>;
  }

  return <View style={{ flex: 1, backgroundColor: theme.background, overflow: 'hidden',
    paddingLeft: insets.left, paddingRight: insets.right }}>
    <Stack.Screen options={{ headerShown: false, title: s.title }} />
    <View style={{ ...styles.row, gap: 12, paddingHorizontal: 12, paddingTop: insets.top + 8, paddingBottom: 6, minHeight: 56 }}>
      <CloseButton label={s.close} onPress={leave} />
      {bar ? <ProgressTrack value={bar.value} label={bar.label} /> : <View style={{ flex: 1 }} />}
    </View>
    {body}
  </View>;
}

/** Route /learn/review/<attemptId>: the review test of one exercise attempt, full screen (startReviewTest / answerReviewQuestion on the website). */
export default function ReviewScreen() {
  const { language, session } = useApp();
  const params = useLocalSearchParams<{ attemptId: string }>();
  const attemptId = String(params.attemptId ?? '');
  // a new key per attempt and language, so nothing of another review is left on screen
  return <Review key={`${session?.user.id}/${language}/${attemptId}`} attemptId={attemptId} />;
}
