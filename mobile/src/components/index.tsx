import { Ionicons } from '@/components/icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { memo, ReactNode, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useHeartClock } from '@/features/quiz/useHeartClock';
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
export function Screen({ children, refreshControl, tab = false, standalone = false, keyboardInsets = standalone }: {
  children: ReactNode; refreshControl?: React.ReactElement; tab?: boolean; standalone?: boolean; keyboardInsets?: boolean;
}) {
  const insets = useSafeAreaInsets();
  // The native stack header and the in-flow tab bar already reserve their own space.
  const headerless = tab || standalone;
  // padding (not margin) on a coloured wrapper, so the strip behind the status bar is the page colour, not the window's grey
  return <View style={{ flex: 1, backgroundColor: c.background, paddingTop: headerless ? insets.top : 0 }}>
  <ScrollView style={{ flex: 1, backgroundColor: c.background }}
    automaticallyAdjustContentInsets={false} contentInsetAdjustmentBehavior="never"
    automaticallyAdjustKeyboardInsets={keyboardInsets} keyboardShouldPersistTaps="handled"
    contentContainerStyle={[styles.screen, {
      paddingTop: tab ? 8 : 20,
      paddingLeft: insets.left + 20, paddingRight: insets.right + 20,
      paddingBottom: tab ? 24 : Math.max(20, insets.bottom + 12),
    }]} refreshControl={refreshControl}>
    {children}
  </ScrollView>
  </View>;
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
    <Circle cx="21" cy="17" r="10" fill="#9db4e0" opacity="0.9" />
    <Circle cx="16" cy="11" r="10" fill={c.softOrange} opacity="0.92" />
  </Svg>;
}
export function Action({ label, onPress, secondary = false, disabled = false }: {
  label: string; onPress: () => void; secondary?: boolean; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled}
    style={{ minWidth: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 6,
      borderRadius: 14, backgroundColor: secondary ? 'transparent' : c.brand, opacity: disabled ? 0.6 : 1 }}>
    <Text style={[styles.bold, { color: secondary ? c.brand : '#fff', textAlign: 'center' }]}>{label}</Text>
  </Pressable>;
}
/** One segment of the status pill: icon + value, centred in an equal share of the width. */
function PillItem({ icon, color, value, label }: { icon: string; color: string; value: string; label: string }) {
  return <View accessible accessibilityLabel={label}
    style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
    <Ionicons name={icon} size={18} color={color} />
    <Text style={{ ...styles.bold, fontSize: 14, flexShrink: 1, textAlign: 'center' }}>{value}</Text>
  </View>;
}
export const StatusPill = memo(function StatusPill() {
  const { data, t, language } = useApp();
  const { hearts } = useHeartClock(data?.quiz?.hearts);
  const p = useMemo(() => data && calculateProgress(data), [data]);
  if (!p) return null;
  const streak = formatDays(language, p.streak);
  return <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 6, paddingVertical: 5,
    backgroundColor: c.cream, borderWidth: 1, borderColor: c.border, borderRadius: 22 }}>
    <PillItem icon="flame" color="#b84e00" value={streak} label={streak} />
    <PillItem icon="flash" color={c.goldInk} value={`${p.xp} XP`} label={`${p.xp} XP`} />
    <PillItem icon="ribbon" color={c.violet} value={`${t('level')} ${p.level}`} label={`${t('level')} ${p.level}`} />
    <PillItem icon="heart" color={c.danger} value={String(hearts)} label={quizStrings[language].hearts(hearts)} />
  </View>;
});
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
      <Circle cx="44" cy="44" r="35" stroke={c.softOrange} strokeWidth="8" fill="none" />
      <Circle cx="44" cy="44" r="35" stroke={c.orange} strokeWidth="8" fill="none"
        strokeDasharray={`${circumference} ${circumference}`}
        strokeDashoffset={circumference * (1 - Math.min(xp / 60, 1))} rotation="-90" origin="44, 44" />
    </Svg><Text style={styles.bold}>{Math.min(xp, 60)}/60</Text>
  </View>;
}
export { MapBackdrop } from './art/MapBackdrop';
export { Mascot } from './art/Mascot';
