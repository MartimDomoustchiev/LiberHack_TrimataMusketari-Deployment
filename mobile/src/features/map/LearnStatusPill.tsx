import { memo, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { styles } from '@/components';
import { Ionicons } from '@/components/icons';
import { useApp } from '@/lib/app-context';
import { formatDays } from '@/lib/i18n';
import { calculateProgress } from '@/lib/progress';
import { theme } from '@/theme';

export const LearnStatusPill = memo(function LearnStatusPill() {
  const { data, t, language } = useApp();
  const progress = useMemo(() => data && calculateProgress(data), [data]);
  if (!progress) return null;
  const items = [
    { icon: 'flame', color: theme.orange, label: formatDays(language, progress.streak) },
    { icon: 'flash', color: theme.brand, label: `${progress.xp} XP` },
    { icon: 'ribbon', color: theme.violet, label: `${t('level')} ${progress.level}` },
  ];
  return <View style={pill.root}>
    {items.map(({ icon, color, label }) => <View key={icon} accessible accessibilityLabel={label} style={pill.item}>
      <Ionicons name={icon} size={18} color={color} />
      <Text style={pill.label}>{label}</Text>
    </View>)}
  </View>;
});

const pill = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 6, paddingVertical: 4,
    backgroundColor: theme.cream, borderWidth: 1, borderColor: theme.border, borderRadius: 22 },
  item: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 6 },
  label: { ...styles.bold, fontSize: 14, flexShrink: 1, textAlign: 'center' },
});
