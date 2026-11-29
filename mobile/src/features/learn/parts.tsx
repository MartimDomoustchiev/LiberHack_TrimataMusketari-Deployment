import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { styles } from '@/components';
import { theme } from '@/theme';
import { BigButton } from '../quiz/parts';
import type { QuizStrings } from '../quiz/strings';

/** Calm full-screen states: preparing the lesson, or why it can't be opened. */
export function Notice({ icon, title, body, children }: {
  icon: ReactNode; title: string; body?: string; children?: ReactNode;
}) {
  return <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center',
    padding: 28, gap: 14 }}>
    {icon}
    <Text accessibilityRole="header" style={{ ...styles.title, fontSize: 21, textAlign: 'center' }}>{title}</Text>
    {!!body && <Text style={{ ...styles.text, textAlign: 'center', lineHeight: 21 }}>{body}</Text>}
    {children}
  </ScrollView>;
}

/** While the AI writes the lesson (up to a minute): a short line that changes, so the wait feels deliberate. */
export function PreparingLine({ lines }: { lines: readonly string[] }) {
  const [at, setAt] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setAt(value => Math.min(value + 1, lines.length - 1)), 4000);
    return () => clearInterval(timer);
  }, [lines]);
  return <Text accessibilityLiveRegion="polite"
    style={{ fontFamily: 'Onest_600SemiBold', fontSize: 14, color: theme.brand, textAlign: 'center' }}>
    {lines[at]}
  </Text>;
}

/** "Stop the exercise?" Same words and look as the quiz game's dialog (features/quiz/LessonScreen.tsx). */
export function QuitDialog({ visible, s, onKeep, onQuit }: {
  visible: boolean; s: QuizStrings; onKeep: () => void; onQuit: () => void;
}) {
  const insets = useSafeAreaInsets();
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onKeep}>
    <View style={{ flex: 1, justifyContent: 'center', paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24,
      paddingLeft: insets.left + 24, paddingRight: insets.right + 24, backgroundColor: '#2e2a4066' }}>
      {/* tapping outside keeps the lesson going; the buttons below are the accessible way */}
      <Pressable accessible={false} focusable={false} onPress={onKeep}
        style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} />
      <ScrollView accessibilityViewIsModal style={{ flexGrow: 0, flexShrink: 1, backgroundColor: theme.card, borderRadius: 22 }}
        contentContainerStyle={{ padding: 22, gap: 12 }}>
        <Text accessibilityRole="header" style={styles.title}>{s.quitTitle}</Text>
        <Text style={styles.text}>{s.quitBody}</Text>
        <View style={{ gap: 8, marginTop: 6 }}>
          <BigButton label={s.quitKeep} onPress={onKeep} />
          <Pressable accessibilityRole="button" accessibilityLabel={s.quitConfirm} onPress={onQuit}
            style={({ pressed }) => ({
              minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
              backgroundColor: pressed ? theme.dangerBg : 'transparent',
            })}>
            <Text style={{ fontFamily: 'Onest_700Bold', fontSize: 16, color: theme.danger, textAlign: 'center' }}>{s.quitConfirm}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  </Modal>;
}
