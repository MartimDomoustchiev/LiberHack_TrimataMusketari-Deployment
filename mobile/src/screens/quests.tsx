import { Stack } from 'expo-router';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Card, GoalRing, Mascot, Screen, StatusPill, styles } from '@/components';
import { HeroPanel } from '@/components/HeroPanel';
import { Ionicons } from '@/components/icons';
import { useApp } from '@/lib/app-context';
import { careerTheme } from '@/lib/career';
import { QuestList } from '@/features/quests/QuestList';
import { calculateProgress, sofiaDate } from '@/lib/progress';
import { theme } from '@/theme';

export default function Quests() {
  const { data, t, language } = useApp();
  const { fontScale } = useWindowDimensions();
  if (!data) return null;
  const p = calculateProgress(data);
  const today = (new Date(`${sofiaDate(new Date())}T00:00:00Z`).getUTCDay() + 6) % 7;
  const bg = language === 'bg';
  const days = bg ? ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const activity = bg ? ['без активност', 'с активност'] : ['inactive', 'active'];
  const streak = bg ? p.streak === 1 ? 'ден поред' : 'дни поред' : 'day streak';
  return <Screen><Stack.Screen options={{ title: t('quests') }} /><StatusPill />
    <Text accessibilityRole="header" style={styles.heading}>{bg ? 'Дневни задачи' : 'Daily quests'}</Text>
    <HeroPanel tone="warm" art={<Mascot theme={careerTheme(data.path?.dream ?? '')} standing size={88} />}>
      <View style={q.numberRow}><Ionicons name="flame" size={32} color={theme.brand} />
        <Text style={q.number}>{p.streak}</Text></View>
      <Text style={styles.title}>{streak}</Text>
    </HeroPanel>
    <Card style={q.week}>
      {days.map((day, i) => <View key={day} accessible
        accessibilityLabel={`${day}, ${activity[Number(p.activity[i])]}`}
        style={[q.day, { minWidth: Math.max(33, Math.ceil(27 * fontScale)) }, i === today && { backgroundColor: theme.softOrange }]}>
        <Text style={q.dayText}>{day}</Text>
        <Ionicons name={p.activity[i] ? 'flame' : 'flame-outline'} size={18}
          color={p.activity[i] ? theme.brand : theme.muted} />
      </View>)}
    </Card>
    <Card style={q.goal}>
      <View style={{ flex: 1, gap: 4 }}><Text accessibilityRole="header" style={styles.title}>{t('dailyGoal')}</Text>
        <Text style={styles.muted}>{bg ? 'Спечели 60 XP' : 'Earn 60 XP'}</Text></View>
      <GoalRing xp={p.dailyXp} />
    </Card>
    <QuestList quests={p.quests} />
  </Screen>;
}

const q = StyleSheet.create({
  numberRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  number: { ...styles.heading, fontSize: 48, color: theme.ember, fontVariant: ['tabular-nums'] },
  week: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, padding: 8 },
  day: { flex: 1, alignItems: 'center', paddingVertical: 8, gap: 6, borderRadius: 10 },
  dayText: { ...styles.muted, fontSize: 12, textAlign: 'center', color: theme.text },
  goal: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 20 },
});
