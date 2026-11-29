import { Pressable, StyleSheet, Text, View } from 'react-native';
import { styles } from '@/components';
import { Ionicons } from '@/components/icons';
import { Medallion } from '@/components/Medallion';
import { theme } from '@/theme';
import type { ChapterSummary } from './learn-map';
import type { LearnMapStrings } from './learn-strings';

export function ChapterRow({ chapter, s, onToggle, motion }: {
  chapter: ChapterSummary; s: LearnMapStrings; onToggle: () => void; motion: boolean;
}) {
  const { title, level, progress, expanded, state } = chapter;
  const count = s.progress(progress.done, progress.total);
  const levelLabel = s.levels[level];
  const label = [title, levelLabel, count, s.chapterState[state], expanded ? s.chapterExpanded : s.chapterFolded].join('. ');
  return <View style={row.wrap}>
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded }} onPress={onToggle}
      style={({ pressed }) => [row.button, state === 'current' && row.current, pressed && row.pressed,
        pressed && motion && row.scale]}>
      <View style={row.text}>
        <Text style={row.level}>{levelLabel}</Text>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.muted}>{count}</Text>
      </View>
      {state === 'passed' && <Medallion size={34} metal="gold" icon="checkmark" />}
      {state === 'complete' && <Ionicons name="checkmark-circle" size={22} color={theme.success} />}
      {state === 'upcoming' && <Ionicons name="lock-closed" size={18} color={theme.muted} />}
      <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={19} color={theme.text} />
    </Pressable>
  </View>;
}

const row = StyleSheet.create({
  wrap: { paddingHorizontal: 20, paddingVertical: 6, backgroundColor: theme.background },
  button: { minWidth: 44, minHeight: 44, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 18,
    borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cream,
    flexDirection: 'row', alignItems: 'center', gap: 10 },
  current: { backgroundColor: theme.lavender, borderColor: theme.brand },
  pressed: { borderColor: theme.silver },
  scale: { transform: [{ scale: 0.99 }] },
  text: { flex: 1, gap: 2 },
  level: { fontFamily: 'Onest_700Bold', fontSize: 12, color: theme.violet },
});
