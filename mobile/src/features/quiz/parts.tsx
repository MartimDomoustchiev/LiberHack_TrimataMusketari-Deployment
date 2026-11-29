import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Easing, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { styles } from '@/components';
import { Ionicons } from '@/components/icons';
import { theme } from '@/theme';
import { QuizIcon } from './icons';
import { splitBlank } from './model';
import type { QuizQuestion } from './rules';
import type { QuizStrings } from './strings';

/** react-native-web has no native animation module; it would warn on every animation. */
export const NATIVE = Platform.OS !== 'web';

type ButtonTone = 'brand' | 'success' | 'danger' | 'outline';

/** A large, full-width button (lesson screens are thumb-driven). */
export function BigButton({ label, onPress, tone = 'brand', disabled = false }: {
  label: string; onPress: () => void; tone?: ButtonTone; disabled?: boolean;
}) {
  const fill = { brand: theme.brand, success: theme.success, danger: theme.danger, outline: theme.card }[tone];
  const outline = tone === 'outline';
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
    disabled={disabled} onPress={onPress}
    style={({ pressed }) => ({
      minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18,
      backgroundColor: disabled ? theme.cream : fill, borderWidth: outline ? 1 : 0, borderColor: theme.border,
      opacity: pressed ? 0.95 : 1,
    })}>
    <Text style={{ fontFamily: 'Onest_700Bold', fontSize: 16, textAlign: 'center',
      color: disabled ? theme.muted : outline ? theme.brand : '#fff' }}>{label}</Text>
  </Pressable>;
}

/** The close button in the lesson's top bar. */
export function CloseButton({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
    style={({ pressed }) => ({
      width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
      backgroundColor: pressed ? theme.border : 'transparent',
    })}>
    <QuizIcon name="close" size={24} color={theme.muted} strokeWidth={2.2} />
  </Pressable>;
}

/** Lesson progress, sliding forward as questions are answered. */
export function ProgressTrack({ value, label }: { value: number; label: string }) {
  const width = useRef(new Animated.Value(value)).current;
  useEffect(() => {
    Animated.timing(width, {
      toValue: value, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: false,
    }).start();
  }, [value, width]);
  return <View accessible accessibilityRole="progressbar" accessibilityLabel={label}
    accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
    style={{ flex: 1, height: 12, borderRadius: 6, backgroundColor: theme.softOrange, overflow: 'hidden' }}>
    <Animated.View style={{
      height: 12, borderRadius: 6, backgroundColor: theme.orange,
      width: width.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
    }} />
  </View>;
}

/** Heart icon and count; a lost heart gives a short pulse and shake. */
export function HeartCounter({ hearts, label }: { hearts: number; label: string }) {
  const scale = useRef(new Animated.Value(1)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const previous = useRef(hearts);
  useEffect(() => {
    if (hearts < previous.current) {
      const step = (value: Animated.Value, toValue: number, duration: number) =>
        Animated.timing(value, { toValue, duration, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE });
      Animated.parallel([
        Animated.sequence([step(scale, 1.35, 140), step(scale, 1, 220)]),
        Animated.sequence([step(shake, -4, 60), step(shake, 4, 60), step(shake, -3, 60), step(shake, 0, 60)]),
      ]).start();
    }
    previous.current = hearts;
  }, [hearts, scale, shake]);
  const empty = hearts <= 0;
  return <View accessible accessibilityLabel={label} accessibilityLiveRegion="polite"
    style={{
      flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6, minWidth: 48, minHeight: 44,
    }}>
    <Animated.View style={{ transform: [{ translateX: shake }, { scale }] }}>
      <Ionicons name={empty ? 'heart-outline' : 'heart'} size={24} color={empty ? theme.muted : theme.danger} />
    </Animated.View>
    <Text style={{ fontFamily: 'Onest_700Bold', fontSize: 18, color: empty ? theme.muted : theme.danger }}>
      {hearts}
    </Text>
  </View>;
}

/** Small label above the question: what kind of question it is. */
export function KindLabel({ children }: { children: string }) {
  return <View style={{ alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10,
    backgroundColor: theme.lavender }}>
    <Text style={{ fontFamily: 'Onest_600SemiBold', fontSize: 13, color: theme.violet }}>{children}</Text>
  </View>;
}

export type Verdict = 'open' | 'right' | 'wrong';

/** The question; a fill-in shows its blank highlighted, filled with the chosen option. */
export function Prompt({ question, chosen, verdict, s }: {
  question: QuizQuestion; chosen: number | null; verdict: Verdict; s: QuizStrings;
}) {
  const text = { fontFamily: 'Onest_700Bold', fontSize: 21, lineHeight: 30, color: theme.ink } as const;
  const parts = question.kind === 'fill' ? splitBlank(question.prompt) : null;
  if (!parts) return <Text accessibilityRole="header" style={text}>{question.prompt}</Text>;
  const filled = chosen === null ? null : question.options[chosen];
  // The stronger fill signals a chosen answer before the verdict is shown.
  let colors = { ink: theme.violet, background: theme.lavender };
  if (verdict === 'right') colors = { ink: theme.success, background: theme.successBg };
  else if (verdict === 'wrong') colors = { ink: theme.danger, background: theme.dangerBg };
  else if (filled) colors = { ink: '#fff', background: theme.brand };
  const blank = filled ?? ' '.repeat(9);
  return <Text accessibilityRole="header" accessibilityLabel={`${parts[0]} ${filled ?? s.blank} ${parts[1]}`}
    style={text}>
    {parts[0]}
    <Text style={{ color: colors.ink, backgroundColor: colors.background, textDecorationLine: 'underline',
      textDecorationColor: colors.ink }}>{blank}</Text>
    {parts[1]}
  </Text>;
}

export type OptionLook = 'idle' | 'selected' | 'right' | 'wrong' | 'faded';

const optionColors: Record<OptionLook, { border: string; background: string; ink: string; key: string }> = {
  idle: { border: theme.border, background: theme.card, ink: theme.ink, key: theme.background },
  selected: { border: theme.brand, background: theme.lavender, ink: theme.violet, key: theme.card },
  right: { border: theme.success, background: theme.successBg, ink: theme.success, key: theme.successBg },
  wrong: { border: theme.danger, background: theme.dangerBg, ink: theme.danger, key: '#f8cfca' },
  faded: { border: theme.border, background: theme.card, ink: theme.muted, key: theme.background },
};

/** One answer. Pressing gives a light squeeze; after "Check" the right and wrong choices are marked. */
export function OptionButton({ label, marker, look, selected, disabled, compact = false, onPress }: {
  label: string; marker?: string; look: OptionLook; selected: boolean; disabled: boolean; compact?: boolean; onPress: () => void;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const press = (toValue: number) => Animated.spring(scale, {
    toValue, speed: 40, bounciness: toValue === 1 ? 6 : 0, useNativeDriver: NATIVE,
  }).start();
  const colors = optionColors[look];
  const icon = look === 'right' ? 'check' : look === 'wrong' ? 'close' : null;
  return <Animated.View style={{ flex: compact ? 1 : undefined, transform: [{ scale }] }}>
    <Pressable accessibilityRole="radio" accessibilityLabel={label}
      aria-checked={selected} aria-disabled={disabled}
      disabled={disabled} onPress={onPress} onPressIn={() => press(0.97)} onPressOut={() => press(1)}
      style={{
        minHeight: compact ? 64 : 58, flexDirection: 'row', alignItems: 'center', gap: 12,
        justifyContent: compact ? 'center' : 'flex-start', paddingHorizontal: 14, paddingVertical: 12,
        borderRadius: 14, borderWidth: 1.5, borderColor: colors.border,
        backgroundColor: colors.background,
      }}>
      {marker && <View style={{ width: 30, height: 30, borderRadius: 9, alignItems: 'center',
        justifyContent: 'center', backgroundColor: colors.key }}>
        <Text style={{ fontFamily: 'Onest_700Bold', fontSize: 14,
          color: look === 'idle' ? theme.muted : colors.ink }}>
          {marker}
        </Text>
      </View>}
      <Text style={{ flexShrink: 1, flex: compact ? undefined : 1, fontFamily: 'Onest_600SemiBold', fontSize: 16, lineHeight: 22,
        color: colors.ink, textAlign: compact ? 'center' : 'left' }}>{label}</Text>
      {icon && <QuizIcon name={icon} size={20} color={colors.ink} strokeWidth={2.4} />}
    </Pressable>
  </Animated.View>;
}

/** Slides up after "Check": right or not, the right answer, why, and Continue. */
export function FeedbackPanel({ right, answer, explain, bottomInset, s, onContinue, children }: {
  right: boolean; answer: string; explain: string; bottomInset: number; s: QuizStrings; onContinue: () => void;
  children?: ReactNode;
}) {
  const slide = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(slide, {
      toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE,
    }).start();
  }, [slide]);
  const ink = right ? theme.success : theme.danger;
  const title = right ? s.correct : s.wrong;
  return <Animated.View accessibilityLiveRegion="assertive" style={{
    opacity: slide,
    transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [160, 0] }) }],
    backgroundColor: right ? theme.successBg : theme.dangerBg, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    maxHeight: '60%', paddingHorizontal: 20, paddingTop: 16, paddingBottom: Math.max(bottomInset, 16) + 4, gap: 12,
  }}>
    <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: 10 }}>
      <View style={{ ...styles.row, gap: 12 }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
          backgroundColor: ink }}>
          <QuizIcon name={right ? 'check' : 'close'} size={20} color="#fff" strokeWidth={2.6} />
        </View>
        <Text accessibilityRole="header" style={{ fontFamily: 'Onest_700Bold', fontSize: 21, color: ink, flex: 1 }}>
          {title}
        </Text>
      </View>
      {!right && <Text style={{ ...styles.text, color: theme.ink }}>
        <Text style={{ fontFamily: 'Onest_600SemiBold' }}>{s.correctAnswer}: </Text>
        <Text style={{ fontFamily: 'Onest_700Bold' }}>{answer}</Text>
      </Text>}
      {!!explain && <Text style={{ ...styles.text, color: theme.ink, lineHeight: 21 }}>{explain}</Text>}
      {children}
    </ScrollView>
    <BigButton label={s.continue} tone={right ? 'success' : 'danger'} onPress={onContinue} />
  </Animated.View>;
}

/** A soft round badge for a big icon (loading, errors, out of hearts). */
export function IconBadge({ children, background }: { children: ReactNode; background: string }) {
  return <View style={{ width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center',
    backgroundColor: background }}>{children}</View>;
}

/** Spinner for the loading and saving states. */
export function Spinner() {
  return <ActivityIndicator size="large" color={theme.brand} />;
}

/** Counts up from 0 to `target` (the XP the server awarded). */
export function useCountUp(target: number, duration = 1000) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    const progress = new Animated.Value(0);
    const listener = progress.addListener(({ value: current }) => setValue(Math.round(current)));
    Animated.timing(progress, {
      toValue: target, duration, delay: 250, easing: Easing.out(Easing.cubic), useNativeDriver: false,
    }).start(({ finished }) => { if (finished) setValue(target); });
    return () => {
      progress.removeListener(listener);
      progress.stopAnimation();
    };
  }, [target, duration]);
  return value;
}
