import { Ionicons } from '@/components/icons';
import { ReactNode, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { heartsNow } from '@/features/quiz/model';
import { MAX_HEARTS } from '@/features/quiz/rules';
import { strings as quizStrings } from '@/features/quiz/strings';
import { useApp } from '@/lib/app-context';
import { formatDays } from '@/lib/i18n';
import { calculateProgress } from '@/lib/progress';
import { theme as c } from '@/theme';

export type IconName = string;
export const styles = StyleSheet.create({
  screen: { flexGrow: 1, padding: 20, gap: 16, backgroundColor: c.background },
  heading: { fontFamily: 'Onest_700Bold', fontSize: 27, color: c.ink },
  title: { fontFamily: 'Onest_700Bold', fontSize: 18, color: c.ink },
  text: { fontFamily: 'Onest_400Regular', fontSize: 15, color: c.text },
  muted: { fontFamily: 'Onest_400Regular', fontSize: 13, color: c.muted },
  bold: { fontFamily: 'Onest_600SemiBold', fontSize: 15, color: c.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
export function Screen({ children, refreshControl }: { children: ReactNode; refreshControl?: React.ReactElement }) {
  return <ScrollView contentContainerStyle={styles.screen} refreshControl={refreshControl}>{children}</ScrollView>;
}
export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[{
    backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: 18,
    padding: 16, gap: 10, shadowColor: c.ink, shadowOpacity: 0.04, shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 }, elevation: 2,
  }, style]}>{children}</View>;
}
export function Mark({ size = 32 }: { size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 32 32">
    <Circle cx="11" cy="17" r="10" fill={c.orange} />
    <Circle cx="21" cy="17" r="10" fill={c.violet} opacity="0.9" />
    <Circle cx="16" cy="11" r="10" fill="#ffb36b" opacity="0.92" />
  </Svg>;
}
export function Action({ label, onPress, secondary = false, disabled = false }: {
  label: string; onPress: () => void; secondary?: boolean; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled}
    style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16,
      borderRadius: 14, backgroundColor: secondary ? 'transparent' : c.brand, opacity: disabled ? 0.6 : 1 }}>
    <Text style={[styles.bold, { color: secondary ? c.brand : '#fff', textAlign: 'center' }]}>{label}</Text>
  </Pressable>;
}
export function StatusPill() {
  const { data, t, language } = useApp();
  const [now, setNow] = useState(() => new Date());
  // quiz hearts (5 until the quiz is set up); one comes back every 30 minutes, so tick while some are missing
  const hearts = heartsNow(data?.quiz, now);
  useEffect(() => {
    if (hearts >= MAX_HEARTS) return;
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, [hearts]);
  if (!data) return null;
  const p = calculateProgress(data);
  return <View style={{ ...styles.row, justifyContent: 'space-around', backgroundColor: c.cream,
    borderWidth: 1, borderColor: c.border, borderRadius: 20, minHeight: 44 }}>
    <View style={styles.row}><Ionicons name="flame" size={19} color={c.orange} />
      <Text style={styles.bold}>{formatDays(language, p.streak)}</Text></View>
    <Text style={styles.bold}>{p.xp} XP</Text>
    <Text style={styles.bold}>{t('level')} {p.level}</Text>
    <View accessible accessibilityLabel={quizStrings[language].hearts(hearts)} style={{ ...styles.row, gap: 6 }}>
      <Ionicons name="heart" size={18} color={c.danger} />
      <Text style={styles.bold}>{hearts}</Text>
    </View>
  </View>;
}
export function ProgressBar({ value }: { value: number }) {
  return <View style={{ height: 8, backgroundColor: c.softOrange, borderRadius: 8, overflow: 'hidden' }}>
    <View style={{ width: `${Math.max(0, Math.min(value, 1)) * 100}%`, height: 8,
      backgroundColor: c.orange, borderRadius: 8 }} />
  </View>;
}
export function GoalRing({ xp }: { xp: number }) {
  const circumference = 2 * Math.PI * 35;
  return <View accessibilityLabel={`${xp}/60 XP`} style={{ width: 88, height: 88,
    alignItems: 'center', justifyContent: 'center' }}>
    <Svg width={88} height={88} style={{ position: 'absolute' }}>
      <Circle cx="44" cy="44" r="35" stroke={c.border} strokeWidth="8" fill="none" />
      <Circle cx="44" cy="44" r="35" stroke={c.orange} strokeWidth="8" fill="none"
        strokeDasharray={`${circumference} ${circumference}`}
        strokeDashoffset={circumference * (1 - Math.min(xp / 60, 1))} rotation="-90" origin="44, 44" />
    </Svg><Text style={styles.bold}>{Math.min(xp, 60)}/60</Text>
  </View>;
}
export { MapBackdrop } from './art/MapBackdrop';
export { Mascot } from './art/Mascot';
