import { useRef, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { styles } from '@/components';
import { Ionicons } from '@/components/icons';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { BigButton, CloseButton } from '../../quiz/parts';
import { strings as quizStrings } from '../../quiz/strings';
import {
  buildTutorContext, MAX_TUTOR_MESSAGE_LENGTH, type ChatMessage, type TutorContext, type TutorScreen,
} from './model';
import { strings, type TutorStrings } from './strings';
import { useTutor } from './useTutor';

function Bubble({ message, s }: { message: ChatMessage; s: TutorStrings }) {
  const mine = message.role === 'user';
  const who = mine ? s.learner : s.tutor;
  return <View accessible accessibilityLabel={s.said(who, message.content) + (message.incomplete ? ` ${s.incomplete}` : '')}
    style={{
      maxWidth: '92%', alignSelf: mine ? 'flex-end' : 'flex-start', gap: 4, paddingHorizontal: 14, paddingVertical: 10,
      borderRadius: 16, borderBottomRightRadius: mine ? 4 : 16, borderBottomLeftRadius: mine ? 16 : 4,
      borderWidth: mine ? 0 : 1, borderColor: theme.border, backgroundColor: mine ? theme.softOrange : theme.card,
    }}>
    <Text style={{ fontFamily: 'Onest_700Bold', fontSize: 12, color: mine ? theme.brand : theme.violet }}>{who}</Text>
    <Text selectable style={{ ...styles.text, lineHeight: 22, color: theme.ink }}>{message.content}</Text>
    {message.incomplete && <Text style={styles.muted}>{s.incomplete}</Text>}
  </View>;
}

/** The AI tutor as a bottom sheet over the lesson. Stays mounted while closed, so the conversation is still there on reopening. */
export function TutorSheet({ visible, context, onClose }: {
  visible: boolean; context: TutorContext; onClose: () => void;
}) {
  const s = useFeatureStrings(strings);
  const q = useFeatureStrings(quizStrings);
  const insets = useSafeAreaInsets();
  const tutor = useTutor({ context, open: visible });
  const scroll = useRef<ScrollViewInstance>(null);
  const following = useRef(true);
  const { chat, sending, error, loadingHistory } = tutor;
  const waiting = sending && !chat[chat.length - 1]?.content;

  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
    {/* The app is edge-to-edge on Android, and React Native then makes the Modal's window edge-to-edge too, so it does not
        resize for the keyboard (see ReactModalHostView); padding is needed on both platforms, as on the other screens. */}
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
      <View style={{ flex: 1, backgroundColor: '#2e2a4066' }}>
        {/* tapping the dimmed area closes it; the close button is the accessible way */}
        <Pressable accessible={false} focusable={false} onPress={onClose}
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} />
        <View accessibilityViewIsModal style={{
          flex: 1, marginTop: insets.top + 24, marginLeft: insets.left, marginRight: insets.right, overflow: 'hidden',
          borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: theme.background,
        }}>
          <View style={{ ...styles.row, gap: 10, paddingLeft: 20, paddingRight: 8, paddingVertical: 8,
            borderBottomWidth: 1, borderColor: theme.border }}>
            <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
              backgroundColor: theme.lavender }}>
              <Ionicons name="chatbubbles" size={20} color={theme.violet} />
            </View>
            <Text accessibilityRole="header" style={{ ...styles.title, flex: 1 }}>{s.title}</Text>
            <CloseButton label={s.close} onPress={onClose} />
          </View>

          <ScrollView ref={scroll} accessibilityLabel={s.conversation} keyboardShouldPersistTaps="handled"
            style={{ flex: 1 }} contentContainerStyle={{ padding: 20, gap: 12 }}
            // stay at the newest words while the answer grows, unless the learner scrolled up to read
            onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
              following.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 48;
            }}
            scrollEventThrottle={64}
            onContentSizeChange={() => { if (following.current) scroll.current?.scrollToEnd({ animated: false }); }}>
            {chat.length === 0 && !loadingHistory && <Text style={{ ...styles.text, lineHeight: 22 }}>{s.empty}</Text>}
            <Text style={{ ...styles.muted, lineHeight: 19 }}>{s.note(q.check)}</Text>
            {loadingHistory && <View accessibilityLiveRegion="polite" style={{ ...styles.row, gap: 10 }}>
              <ActivityIndicator color={theme.brand} />
              <Text style={{ ...styles.muted, flex: 1 }}>{s.loadingHistory}</Text>
            </View>}
            {chat.map(message => message.content || message.role === 'user'
              ? <Bubble key={message.id} message={message} s={s} /> : null)}
            {waiting && <View accessibilityLiveRegion="polite" style={{ ...styles.row, gap: 10 }}>
              <ActivityIndicator color={theme.brand} />
              <Text style={{ ...styles.muted, flex: 1 }}>{s.waiting}</Text>
            </View>}
          </ScrollView>

          <View style={{ gap: 8, paddingHorizontal: 20, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 12) + 4,
            borderTopWidth: 1, borderColor: theme.border, backgroundColor: theme.background }}>
            {!!error && <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{
              ...styles.text, color: theme.danger, backgroundColor: theme.dangerBg, borderRadius: 12,
              paddingHorizontal: 12, paddingVertical: 8,
            }}>{error}</Text>}
            <TextInput accessibilityLabel={s.inputLabel} placeholder={s.placeholder} placeholderTextColor={theme.muted}
              multiline maxLength={MAX_TUTOR_MESSAGE_LENGTH} editable={!sending} value={tutor.draft}
              onChangeText={tutor.setDraft}
              style={{
                minHeight: 48, maxHeight: 140, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14,
                borderWidth: 1, borderColor: theme.border, backgroundColor: theme.card, color: theme.ink,
                fontFamily: 'Onest_400Regular', fontSize: 16, lineHeight: 22, textAlignVertical: 'top',
              }} />
            <View style={{ ...styles.row, justifyContent: 'space-between', gap: 12 }}>
              <Text style={{ ...styles.muted, flexShrink: 1 }}>{s.count(tutor.draft.length, MAX_TUTOR_MESSAGE_LENGTH)}</Text>
              <View style={{ minWidth: 130 }}>
                <BigButton label={s.send} disabled={!tutor.canSend} onPress={() => void tutor.send()} />
              </View>
            </View>
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

/**
 * "Ask AI" in the lesson's top bar and the sheet it opens. It keeps its own open state, so the lesson screen only
 * says where the learner is; the context is read when a question is sent.
 */
export function TutorButton({ lessonId, screen }: { lessonId: string; screen: TutorScreen }) {
  const s = useFeatureStrings(strings);
  const [open, setOpen] = useState(false);
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={s.open} onPress={() => setOpen(true)} hitSlop={4}
      style={({ pressed }) => ({
        ...styles.row, gap: 6, flexShrink: 0, minHeight: 44, paddingHorizontal: 14, borderRadius: 22,
        backgroundColor: pressed ? theme.border : theme.lavender,
      })}>
      <Ionicons name="chatbubbles" size={18} color={theme.violet} />
      <Text style={{ fontFamily: 'Onest_600SemiBold', fontSize: 14, color: theme.violet }}>{s.open}</Text>
    </Pressable>
    <TutorSheet visible={open} context={buildTutorContext(lessonId, screen)} onClose={() => setOpen(false)} />
  </>;
}
