import { useEffect, useRef } from 'react';
import { Animated, Easing, ScrollView, Text, View } from 'react-native';
import { Mascot, styles } from '@/components';
import { Ionicons } from '@/components/icons';
import type { Theme } from '@/lib/career';
import { theme } from '@/theme';
import { GOLD, GOLD_INK, GOLD_SOFT, QuizIcon } from './icons';
import type { LessonResult } from './model';
import { BigButton, IconBadge, NATIVE, Spinner, useCountUp } from './parts';
import { HEART_REFILL_MS } from './rules';
import type { QuizStrings } from './strings';

function useEntrance() {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(value, {
      toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE,
    }).start();
  }, [value]);
  return {
    opacity: value,
    transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
  };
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
    <Text style={{ ...styles.muted, fontSize: 12 }} numberOfLines={1}>{label}</Text>
  </View>;
}

/** "Lesson complete!": the career mascot, the XP the server awarded (counting up), score and hearts. */
export function Results({ result, career, replay, hasNext, subtitle, bottomInset, s, onNext, onMap }: {
  result: LessonResult; career: Theme; replay: boolean; hasNext: boolean; subtitle: string; bottomInset: number;
  s: QuizStrings; onNext: () => void; onMap: () => void;
}) {
  const xp = useCountUp(result.xp);
  const entrance = useEntrance();
  const next = hasNext && result.hearts > 0;
  return <View style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, gap: 20 }}>
      <Animated.View style={[{ alignItems: 'center', gap: 12 }, entrance]}>
        <View style={{ width: 168, height: 168, borderRadius: 84, alignItems: 'center', justifyContent: 'center',
          backgroundColor: theme.lavender }}>
          <Mascot theme={career} size={140} />
        </View>
        {result.perfect && <View style={{ ...styles.row, gap: 6, paddingHorizontal: 12, paddingVertical: 6,
          borderRadius: 14, backgroundColor: GOLD_SOFT, borderWidth: 1, borderColor: GOLD }}>
          <QuizIcon name="star" size={16} color={GOLD} filled />
          <Text style={{ fontFamily: 'Onest_700Bold', fontSize: 14, color: GOLD_INK }}>{s.perfect}</Text>
        </View>}
        <Text accessibilityRole="header" style={{ ...styles.heading, textAlign: 'center' }}>{s.doneTitle}</Text>
        <Text style={{ ...styles.text, textAlign: 'center' }}>{subtitle}</Text>
      </Animated.View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Stat icon={<QuizIcon name="bolt" size={22} color={theme.orange} filled />} value={`+${xp}`}
          label={s.xpEarned} accessibilityLabel={s.xpEarnedLabel(result.xp)} />
        <Stat icon={<QuizIcon name="target" size={22} color={theme.success} />}
          value={`${result.correct}/${result.total}`} label={s.correctLabel}
          accessibilityLabel={s.score(result.correct, result.total)} />
        <Stat icon={<Ionicons name="heart" size={22} color={theme.danger} />} value={String(result.hearts)}
          label={s.heartsLabel} accessibilityLabel={s.hearts(result.hearts)} />
      </View>
      {replay && <Text style={{ ...styles.muted, textAlign: 'center' }}>{s.replayNote}</Text>}
      {result.hearts === 0 && <Text style={{ ...styles.muted, textAlign: 'center' }}>
        {s.outBody(Math.round(HEART_REFILL_MS / 60000))}
      </Text>}
    </ScrollView>
    <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: Math.max(bottomInset, 16) + 4, gap: 8 }}>
      {next && <BigButton label={s.nextLesson} onPress={onNext} />}
      <BigButton label={s.toMap} tone={next ? 'outline' : 'brand'} onPress={onMap} />
    </View>
  </View>;
}

/** Hearts ran out mid-lesson: the lesson is saved with what was answered; a heart comes back in 30 min. */
export function OutOfHearts({ result, saving, error, bottomInset, s, onRetry, onMap }: {
  result: LessonResult | null; saving: boolean; error: string | null; bottomInset: number;
  s: QuizStrings; onRetry: () => void; onMap: () => void;
}) {
  const entrance = useEntrance();
  return <View style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, gap: 14 }}>
      <Animated.View style={[{ alignItems: 'center', gap: 12 }, entrance]}>
        <IconBadge background={theme.dangerBg}>
          <Ionicons name="heart-outline" size={44} color={theme.danger} />
        </IconBadge>
        <Text accessibilityRole="header" style={{ ...styles.heading, textAlign: 'center' }}>{s.outTitle}</Text>
        <Text style={{ ...styles.title, color: theme.text, textAlign: 'center' }}>
          {s.outBody(Math.round(HEART_REFILL_MS / 60000))}
        </Text>
        <Text style={{ ...styles.text, textAlign: 'center' }}>{s.outNote}</Text>
      </Animated.View>
      {saving && <View style={{ alignItems: 'center', gap: 8 }}>
        <Spinner />
        <Text style={styles.muted}>{s.saving}</Text>
      </View>}
      {result && <View style={{ alignSelf: 'center', ...styles.row, gap: 8, paddingHorizontal: 14,
        paddingVertical: 8, borderRadius: 14, backgroundColor: theme.softOrange }}>
        <QuizIcon name="bolt" size={18} color={theme.orange} filled />
        <Text style={{ ...styles.bold, color: theme.brand }}>
          {s.xpEarnedLabel(result.xp)} · {s.score(result.correct, result.total)}
        </Text>
      </View>}
      {error && <Text accessibilityRole="alert"
        style={{ ...styles.text, color: theme.danger, textAlign: 'center' }}>
        {error}
      </Text>}
    </ScrollView>
    <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: Math.max(bottomInset, 16) + 4, gap: 8 }}>
      {error && <BigButton label={s.retry} onPress={onRetry} />}
      <BigButton label={s.toMap} tone={error ? 'outline' : 'brand'} disabled={saving} onPress={onMap} />
    </View>
  </View>;
}
