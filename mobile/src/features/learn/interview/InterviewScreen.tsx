import { router, Stack, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProgressBar, styles } from '@/components';
import { Ionicons } from '@/components/icons';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { QuizIcon } from '../../quiz/icons';
import { BigButton, CloseButton, IconBadge, ProgressTrack, Spinner } from '../../quiz/parts';
import { strings as quizStrings } from '../../quiz/strings';
import { Notice, PreparingLine, QuitDialog } from '../parts';
import {
  ANSWER_LIMIT, canFinish, canRetryStart, canSend, interviewProgress, isAwaitingAnswer, lessonHref, lessonTitle,
  MAX_QUESTIONS, MIN_QUESTIONS, scoreFraction, scoreText, type InterviewSession, type InterviewTurn, type SavedInterview,
} from './model';
import { strings, type InterviewStrings } from './strings';
import { useInterview, type Busy } from './useInterview';

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

function positionLabel(s: InterviewStrings, session: InterviewSession) {
  return canFinish(session) ? s.complete : s.question(session.questionCount, MIN_QUESTIONS, MAX_QUESTIONS);
}

/** The interviewer on the left, the learner on the right. */
function Bubble({ turn, s }: { turn: InterviewTurn; s: InterviewStrings }) {
  const mine = turn.role === 'candidate';
  const who = mine ? s.you : s.interviewer;
  return <View accessible accessibilityLabel={`${who}. ${turn.content}`} style={{
    alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '88%', gap: 4, paddingHorizontal: 14, paddingVertical: 10,
    borderRadius: 18, borderBottomRightRadius: mine ? 6 : 18, borderBottomLeftRadius: mine ? 18 : 6, borderWidth: 1,
    borderColor: theme.border, backgroundColor: mine ? theme.lavender : theme.card,
  }}>
    <Text style={{ fontFamily: 'Onest_600SemiBold', fontSize: 12, color: mine ? theme.brand : theme.ember }}>{who}</Text>
    <Text style={{ ...styles.text, color: theme.ink, lineHeight: 22 }}>{turn.content}</Text>
  </View>;
}

function statusText(s: InterviewStrings, busy: Exclude<Busy, null>) {
  return busy === 'finish' ? s.evaluating : busy === 'resync' ? s.checking : s.thinking;
}

function Transcript({ session, busy, s }: { session: InterviewSession; busy: Busy; s: InterviewStrings }) {
  const scroll = useRef<ScrollViewInstance>(null);
  const turns = session.transcript.length;
  // The screen reader reads each new question (the first one too, and the open question of a resumed interview).
  // The message is only read when the chat grew, not when the server's answer is the same chat again.
  const announced = useRef(0);
  useEffect(() => {
    const latest = session.transcript[turns - 1];
    if (turns > announced.current && latest?.role === 'interviewer') {
      AccessibilityInfo.announceForAccessibility(`${s.newQuestion}. ${latest.content}`);
    }
    announced.current = turns;
  }, [session.transcript, turns, s.newQuestion]);

  const toEnd = (animated: boolean) => scroll.current?.scrollToEnd({ animated });
  return <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: 6, gap: 10 }}
    keyboardShouldPersistTaps="handled"
    // new messages, and the keyboard making the list shorter, both keep the newest in view
    onContentSizeChange={() => toEnd(true)} onLayout={() => toEnd(false)}>
    {session.transcript.map((turn, index) => <Bubble key={index} turn={turn} s={s} />)}
    {busy !== null && <View style={{ ...styles.row, gap: 10, paddingVertical: 6 }}>
      <ActivityIndicator color={theme.brand} />
      <Text accessibilityLiveRegion="polite" style={{ ...styles.muted, flex: 1 }}>{statusText(s, busy)}</Text>
    </View>}
  </ScrollView>;
}

const footer = (bottom: number) => ({
  paddingHorizontal: 16, paddingTop: 10, paddingBottom: bottom, gap: 8, borderTopWidth: 1, borderColor: theme.border,
  backgroundColor: theme.background,
}) as const;

function ErrorLine({ message }: { message: string | null }) {
  if (!message) return null;
  return <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ ...styles.text, color: theme.danger }}>
    {message}
  </Text>;
}

function Composer({ draft, busy, error, bottom, s, onChange, onSend }: {
  draft: string; busy: Busy; error: string | null; bottom: number; s: InterviewStrings;
  onChange: (value: string) => void; onSend: () => void;
}) {
  const waiting = busy !== null;
  const full = draft.length >= ANSWER_LIMIT;
  return <View style={footer(bottom)}>
    <ErrorLine message={error} />
    <TextInput accessibilityLabel={s.answerLabel} value={draft} onChangeText={onChange} editable={!waiting} multiline
      maxLength={ANSWER_LIMIT} placeholder={s.placeholder} placeholderTextColor={theme.muted} textAlignVertical="top"
      style={{ ...styles.text, fontSize: 16, color: theme.ink, minHeight: 72, maxHeight: 132, borderWidth: 1,
        borderColor: theme.border, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10,
        backgroundColor: waiting ? theme.background : theme.card }} />
    <Text style={{ ...styles.muted, textAlign: 'right', color: full ? theme.danger : theme.muted }}>
      {s.counter(draft.length, ANSWER_LIMIT)}
    </Text>
    <BigButton label={s.send} disabled={!canSend(draft, waiting)} onPress={onSend} />
  </View>;
}

function Chat({ session, iv, s, bottom }: {
  session: InterviewSession; iv: ReturnType<typeof useInterview>; s: InterviewStrings; bottom: number;
}) {
  const waiting = iv.busy !== null;
  let footerBody: React.ReactNode;
  if (isAwaitingAnswer(session)) {
    footerBody = <Composer draft={iv.draft} busy={iv.busy} error={iv.error} bottom={bottom} s={s}
      onChange={iv.setDraft} onSend={iv.send} />;
  } else if (canFinish(session)) {
    footerBody = <View style={footer(bottom)}>
      <ErrorLine message={iv.error} />
      <Text style={styles.text}>{s.completeNote}</Text>
      <BigButton label={s.finish} disabled={waiting} onPress={iv.finish} />
    </View>;
  } else {
    // no open question and too few answers to score: the server never leaves a chat like this, so ask it again
    footerBody = <View style={footer(bottom)}>
      <ErrorLine message={iv.error ?? s.stuck} />
      <BigButton label={s.reload} disabled={waiting} onPress={iv.reload} />
    </View>;
  }
  return <>
    <Text accessibilityLiveRegion="polite" style={{ ...styles.muted, paddingHorizontal: 20, paddingBottom: 2 }}>
      {positionLabel(s, session)}
    </Text>
    <Transcript session={session} busy={iv.busy} s={s} />
    {footerBody}
  </>;
}

function Result({ saved, fresh, bottom, s }: { saved: SavedInterview; fresh: boolean; bottom: number; s: InterviewStrings }) {
  const { data } = useApp();
  const lessons = data?.learn?.lessons;
  const { passed } = saved;
  return <View style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 8, gap: 22 }}>
      <View style={{ alignItems: 'center', gap: 10 }}>
        <IconBadge background={passed ? theme.successBg : theme.lavender}>
          <QuizIcon name={passed ? 'check' : 'target'} size={40} color={passed ? theme.success : theme.violet} strokeWidth={2.4} />
        </IconBadge>
        <Text accessibilityRole="header" style={{ ...styles.heading, textAlign: 'center' }}>{passed ? s.passed : s.notYet}</Text>
        <Text style={{ ...styles.text, textAlign: 'center' }}>{passed ? s.passedBody : s.notYetBody}</Text>
        {saved.retryHours > 0 && <Text style={{ ...styles.bold, textAlign: 'center' }}>{s.cooldown(saved.retryHours)}</Text>}
        {!fresh && <Text style={{ ...styles.muted, textAlign: 'center' }}>{s.savedNote}</Text>}
      </View>
      {saved.scores.length > 0 && <View style={{ gap: 14 }}>
        <Text accessibilityRole="header" style={styles.title}>{s.scores}</Text>
        {saved.scores.map(({ skill, score }, index) => <View key={`${index}:${skill}`} accessible
          accessibilityRole="progressbar" accessibilityLabel={s.score(skill, scoreText(score))}
          accessibilityValue={{ min: 0, max: 100, now: Math.round(score) }} style={{ gap: 6 }}>
          <View style={{ ...styles.row, justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <Text style={{ ...styles.bold, flex: 1 }}>{skill}</Text>
            <Text style={styles.bold}>{scoreText(score)}</Text>
          </View>
          <ProgressBar value={scoreFraction(score)} />
        </View>)}
      </View>}
      {saved.improvements.length > 0 && <View style={{ gap: 10 }}>
        <Text accessibilityRole="header" style={styles.title}>{s.improvements}</Text>
        {saved.improvements.map((item, index) => {
          const title = lessonTitle(lessons, item.lessonId);
          return <Pressable key={index} accessibilityRole="button" accessibilityLabel={s.improvement(item.action, title)}
            accessibilityHint={s.openLesson} onPress={() => router.push(lessonHref(item.lessonId))}
            style={({ pressed }) => ({
              minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 16,
              borderWidth: 1, borderColor: theme.border, backgroundColor: pressed ? theme.background : theme.card,
            })}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ ...styles.text, color: theme.ink, lineHeight: 21 }}>{item.action}</Text>
              {!!title && <Text style={{ ...styles.bold, color: theme.brand }}>{title}</Text>}
            </View>
            <Ionicons name="chevron-forward" size={20} color={theme.brand} />
          </Pressable>;
        })}
      </View>}
    </ScrollView>
    <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: bottom }}>
      <BigButton label={s.toPath} onPress={leave} />
    </View>
  </View>;
}

function Interview({ chapterId }: { chapterId: string }) {
  const s = useFeatureStrings(strings);
  const q = useFeatureStrings(quizStrings);
  const insets = useSafeAreaInsets();
  const iv = useInterview(chapterId);
  const { phase } = iv;
  const [quitOpen, setQuitOpen] = useState(false);
  const [quitting, setQuitting] = useState(false);
  const pending = useRef<(() => void) | null>(null);

  // Mid-interview the interview stays open on the server and resumes, so leaving only asks once.
  const guarded = phase.name === 'chat' && !quitting;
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

  const bottom = Math.max(insets.bottom, 16) + 4;
  let body: React.ReactNode;
  if (phase.name === 'starting') {
    body = <Notice icon={<Spinner />} title={s.preparing} body={s.preparingBody}>
      <PreparingLine lines={s.preparingSteps} />
    </Notice>;
  } else if (phase.name === 'failed') {
    // The interview actions send no reason, so retrying is offered; the server answers the same for a locked chapter.
    const canRetry = canRetryStart(phase.reason);
    body = <Notice title={s.unavailable} body={phase.message}
      icon={<IconBadge background={theme.lavender}><Ionicons name="chatbubbles" size={36} color={theme.violet} /></IconBadge>}>
      <View style={{ alignSelf: 'stretch', gap: 8, marginTop: 8 }}>
        {canRetry && <BigButton label={s.retry} onPress={iv.retryStart} />}
        <BigButton label={s.back} tone={canRetry ? 'outline' : 'brand'} onPress={leave} />
      </View>
    </Notice>;
  } else if (phase.name === 'chat') {
    body = <Chat session={phase.session} iv={iv} s={s} bottom={bottom} />;
  } else {
    body = <Result saved={phase.saved} fresh={phase.fresh} bottom={bottom} s={s} />;
  }

  // the dialog's words from the lesson are about losing progress; here nothing is lost but an unsent answer
  const leaveStrings = { ...q, quitTitle: s.leaveTitle, quitBody: s.leaveBody, quitKeep: s.leaveKeep, quitConfirm: s.leaveConfirm };
  return <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.background,
    paddingLeft: insets.left, paddingRight: insets.right }}
    behavior={Platform.OS === 'web' ? undefined : 'padding'}>
    <Stack.Screen options={{ headerShown: false, gestureEnabled: false, title: s.title }} />
    <View style={{ ...styles.row, gap: 12, paddingHorizontal: 12, paddingTop: insets.top + 8, paddingBottom: 6, minHeight: 56 }}>
      <CloseButton label={s.close} onPress={close} />
      {phase.name === 'chat'
        ? <ProgressTrack value={interviewProgress(phase.session)} label={positionLabel(s, phase.session)} />
        : <View style={{ flex: 1 }} />}
    </View>
    {body}
    <QuitDialog visible={quitOpen} s={leaveStrings} onKeep={keep} onQuit={quit} />
  </KeyboardAvoidingView>;
}

/** Route /learn/interview/<chapterId>: the chapter interview (startInterview / answerInterview / finishInterview on the website). */
export default function InterviewScreen() {
  const { language, session } = useApp();
  const params = useLocalSearchParams<{ chapterId: string }>();
  const chapterId = String(params.chapterId ?? '');
  // a new key per chapter, account and language, so nothing of an earlier interview stays on screen
  return <Interview key={`${session?.user.id}/${language}/${chapterId}`} chapterId={chapterId} />;
}
