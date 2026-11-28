import { Link, router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Action, Card, Mascot, ProgressBar, Screen, styles } from '@/components';
import { HeroPanel } from '@/components/HeroPanel';
import { Ionicons } from '@/components/icons';
import { strings as learnStrings } from '@/features/learn/strings';
import { leagueName, leaguePreview } from '@/features/league/model';
import { useWeeklyLeague } from '@/features/league/useWeeklyLeague';
import { QuestList } from '@/features/quests/QuestList';
import { useApp } from '@/lib/app-context';
import { careerTheme } from '@/lib/career';
import { formatDays } from '@/lib/i18n';
import { calculateProgress } from '@/lib/progress';
import { theme } from '@/theme';
import { homeGame } from './model';
import { strings } from './strings';

export default function HomeScreen() {
  const { data, language, t, refreshing, refresh } = useApp();
  const s = strings[language];
  const learn = learnStrings[language];
  const path = data?.learn ?? null;
  const game = useMemo(() => homeGame(path), [path]);
  const league = useWeeklyLeague();

  if (!data) return null;
  const progress = calculateProgress(data);
  const goal = progress.quests.find(quest => quest.key === 'earnToday');
  const { leaders, place } = leaguePreview(league.rows);
  const dream = path?.path.dream ?? data.path?.dream ?? '';
  return <Screen tab refreshControl={<RefreshControl refreshing={refreshing || league.refreshing} onRefresh={() => {
    void refresh();
    void league.load(true);
  }} />}>
    <HeroPanel tone="warm" art={<Mascot theme={careerTheme(dream)} standing size={76} />}>
      {game.kind === 'lesson' ? <>
        <Text style={styles.muted}>{game.lesson.chapterTitle}</Text>
        <Text accessibilityRole="header" style={styles.title}>{game.lesson.title}</Text>
        <Action label={learn.continue} onPress={() => router.push({
          pathname: '/learn/[lessonId]', params: { lessonId: game.lesson.id },
        })} />
      </> : <>
        <Text accessibilityRole="header" style={styles.title}>{learn.title}</Text>
        {game.kind === 'create'
          ? <Action label={learn.emptyPath.action} onPress={() => router.push('/learn/new')} />
          : <Action label={s.openPath} onPress={() => router.navigate('/map')} />}
      </>}
    </HeroPanel>

    <Card>
      <View style={local.line}>
        <Ionicons name="flame" size={20} color={theme.brand} />
        <Text style={local.main}>{t('streak')}</Text>
        <Text style={styles.bold}>{formatDays(language, progress.streak)}</Text>
      </View>
      {goal && <>
        <View style={local.line}>
          <Ionicons name="flash" size={20} color={theme.brand} />
          <Text style={local.main}>{t('dailyGoal')}</Text>
          <Text style={styles.bold}>{s.dailyXp(progress.dailyXp, goal.target)}</Text>
        </View>
        <ProgressBar value={progress.dailyXp / goal.target} />
      </>}
    </Card>

    <View style={{ gap: 4 }}>
      <Link href="/quests" asChild>
        <Pressable accessibilityRole="link" accessibilityLabel={s.allQuests} style={local.lineLink}>
          <Text accessibilityRole="header" style={[styles.title, { flex: 1 }]}>{s.todaysQuests}</Text>
          <Ionicons name="chevron-forward" size={18} color={theme.brand} />
        </Pressable>
      </Link>
      <QuestList quests={progress.quests} />
    </View>

    <Link href="/league" asChild>
      <Pressable accessibilityRole="link" style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
        <Card>
          <View style={local.line}>
            <Ionicons name="trophy-outline" size={22} color={theme.brand} />
            <Text accessibilityRole="header" style={[styles.title, { flex: 1 }]}>{s.league}</Text>
            <Ionicons name="chevron-forward" size={18} color={theme.brand} />
          </View>
          {place !== undefined && <Text style={styles.bold}>{s.place(place)}</Text>}
          {leaders.map(row => <View key={row.place} style={local.line}>
            <Text style={local.place}>{row.place}</Text>
            <Text style={local.main}>{leagueName(row, language)}</Text>
            <Text style={styles.muted}>{row.xp.toLocaleString(language === 'bg' ? 'bg-BG' : 'en-US')} XP</Text>
          </View>)}
          {league.state === 'loading' && <Text style={styles.muted}>{t('loading')}</Text>}
          {league.state === 'soon' && <Text style={styles.muted}>{t('leagueSoon')}</Text>}
          {league.state === 'error' && <Text style={styles.muted}>{t('error')}</Text>}
          {league.state === 'ready' && place === undefined && (
            <Text style={styles.muted}>{leaders.length ? s.noPlace : s.noParticipants}</Text>
          )}
        </Card>
      </Pressable>
    </Link>
  </Screen>;
}

const local = StyleSheet.create({
  line: { ...styles.row, flexWrap: 'wrap' },
  lineLink: { ...styles.row, minHeight: 44 },
  main: { ...styles.bold, flexGrow: 1, flexShrink: 1 },
  place: { ...styles.bold, color: theme.brand, minWidth: 20, fontVariant: ['tabular-nums'] },
});
