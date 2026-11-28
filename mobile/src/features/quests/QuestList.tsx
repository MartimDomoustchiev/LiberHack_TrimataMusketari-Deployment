import { StyleSheet, Text, View } from 'react-native';
import { Card, ProgressBar, styles } from '@/components';
import { Ionicons } from '@/components/icons';
import { useApp } from '@/lib/app-context';
import type { TranslationKey } from '@/lib/i18n';
import type { calculateProgress } from '@/lib/progress';
import { theme } from '@/theme';

const icons: Record<string, string> = {
  lessonsToday: 'school', perfectToday: 'star', earnToday: 'flash', logToday: 'book',
};

export function QuestList({ quests }: { quests: ReturnType<typeof calculateProgress>['quests'] }) {
  const { t } = useApp();
  return <Card style={q.list}>
    {quests.map((quest, i) => {
      const done = quest.current >= quest.target;
      return <View key={quest.key} style={[q.quest, i > 0 && q.divider]}>
        <View style={[q.icon, { backgroundColor: done ? theme.successBg : theme.softOrange }]}>
          <Ionicons name={done ? 'checkmark' : icons[quest.key]} size={22}
            color={done ? theme.success : theme.brand} />
        </View>
        <View style={{ flex: 1, gap: 8 }}>
          <View style={q.line}><Text style={[styles.bold, { flex: 1 }]}>{t(quest.key as TranslationKey)}</Text>
            <Text style={q.count}>{quest.current}/{quest.target}</Text></View>
          <ProgressBar value={quest.current / quest.target} />
        </View>
      </View>;
    })}
  </Card>;
}

const q = StyleSheet.create({
  list: { gap: 0, paddingVertical: 0 },
  quest: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 16 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.border },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  count: { ...styles.muted, fontFamily: 'Onest_600SemiBold', fontVariant: ['tabular-nums'] },
});
