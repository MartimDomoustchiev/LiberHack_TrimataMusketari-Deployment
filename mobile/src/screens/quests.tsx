import { Ionicons } from '@/components/icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Text, View } from 'react-native';
import { Card, GoalRing, IconName, ProgressBar, Screen, StatusPill, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { formatDays, TranslationKey } from '@/lib/i18n';
import { calculateProgress, sofiaDate } from '@/lib/progress';
import { theme } from '@/theme';

export default function Quests() {
  const { data, t, language } = useApp();
  if (!data) return null;
  const p = calculateProgress(data);
  const today = (new Date(`${sofiaDate(new Date())}T00:00:00Z`).getUTCDay() + 6) % 7;
  const days = language === 'bg' ? ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'] :
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  // lessonsToday, perfectToday, earnToday, logToday (src/lib/progress.ts)
  const icons: IconName[] = ['school-outline', 'star-outline', 'flash-outline', 'book-outline'];
  return <Screen><StatusPill /><Text style={styles.heading}>{t('quests')}</Text>
    <LinearGradient colors={[theme.lavender, '#e5ddfc']} style={{ borderRadius: 20, padding: 22 }}>
      <View style={{ ...styles.row, justifyContent: 'space-between' }}>
        <View><Text style={{ ...styles.heading, fontSize: 48 }}>{p.streak}</Text>
          <Text style={styles.title}>{language === 'bg' ? `${formatDays(language, p.streak).split(' ')[1]} поредица` : 'day streak'}</Text></View>
        <Ionicons name="flame" size={88} color={theme.orange} />
      </View>
    </LinearGradient>
    <Card><View style={{ ...styles.row, justifyContent: 'space-between' }}>
      {days.map((day, index) => <View key={day} style={{ alignItems: 'center', gap: 8,
        backgroundColor: today === index ? theme.softOrange : 'transparent', borderRadius: 12, padding: 5 }}>
        <Text style={styles.muted}>{day}</Text>
        <Ionicons name={p.activity[index] ? 'flame' : 'flame-outline'} size={22}
          color={p.activity[index] ? theme.orange : theme.muted} />
      </View>)}
    </View></Card>
    <Card style={{ backgroundColor: theme.cream, flexDirection: 'row', alignItems: 'center',
      justifyContent: 'space-between' }}><View><Text style={styles.title}>{t('dailyGoal')}</Text>
      <Text style={styles.muted}>60 XP</Text></View><GoalRing xp={p.dailyXp} /></Card>
    {p.quests.map((quest, index) => <Card key={quest.key}>
      <View style={styles.row}><Ionicons name={icons[index]} size={25} color={theme.brand} />
        <Text style={{ ...styles.bold, flex: 1 }}>{t(quest.key as TranslationKey)}</Text>
        {quest.current >= quest.target ? <Ionicons name="checkmark-circle" size={24} color={theme.success} /> :
          <Text style={styles.bold}>{quest.current}/{quest.target}</Text>}</View>
      <ProgressBar value={quest.current / quest.target} />
    </Card>)}
  </Screen>;
}
