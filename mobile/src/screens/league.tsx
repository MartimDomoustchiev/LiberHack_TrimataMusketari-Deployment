import { Ionicons } from '@/components/icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { RefreshControl, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { HeroPanel } from '@/components/HeroPanel';
import { Action, Card, Screen, StatusPill, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { formatDays } from '@/lib/i18n';
import { sofiaDate } from '@/lib/progress';
import { supabase } from '@/lib/supabase';
import { theme } from '@/theme';

type Row = { place: number; first_name: string; initials: string; xp: number; is_me: boolean };
function Shield() {
  const outline = 'M48 4 Q68 15 86 17 V46 Q86 76 48 97 Q10 76 10 46 V17 Q29 15 48 4 Z';
  return <Svg accessible={false} width={92} height={102} viewBox="0 0 96 102">
    <Defs><LinearGradient id="shield" x1="0%" y1="0%" x2="100%" y2="100%">
      <Stop offset="0" stopColor={theme.goldSoft} /><Stop offset="0.4" stopColor={theme.gold} />
      <Stop offset="0.8" stopColor={theme.goldSoft} /><Stop offset="1" stopColor={theme.bronze} />
    </LinearGradient></Defs>
    <Path d={outline} fill="url(#shield)" stroke={theme.goldInk} strokeWidth="2" />
    <Path d="M48 12 Q64 21 78 23 V46 Q78 70 48 88 Q18 70 18 46 V23 Q33 21 48 12 Z"
      fill="none" stroke={theme.goldInk} strokeWidth="1.5" />
    <Path d="M48 25 L53 39 L68 40 L56 50 L60 65 L48 57 L36 65 L40 50 L28 40 L43 39 Z"
      fill={theme.goldInk} stroke={theme.goldSoft} strokeWidth="1.3" />
    <Path d="M39 72 L48 78 L57 72" stroke={theme.goldInk} fill="none" />
  </Svg>;
}

const podium = [theme.goldSoft, theme.silverSoft, theme.softOrange];
const rims = [theme.gold, theme.silver, theme.bronze];
function LeagueRow({ row, language }: { row: Row; language: string }) {
  const bg = language === 'bg';
  const name = row.is_me ? bg ? 'Ти' : 'You'
    : [row.first_name, row.initials && `${row.initials}.`].filter(Boolean).join(' ') || (bg ? 'Участник' : 'Member');
  const medal = row.place <= 3;
  return <View accessible accessibilityLabel={`${row.place}. ${name}, ${row.xp} XP`}
    style={[list.row, row.is_me && list.me]}>
    <View style={[list.rank, medal && {
      backgroundColor: podium[row.place - 1], borderWidth: 1, borderColor: rims[row.place - 1],
    }]}>
      <Text style={styles.bold}>{row.place}</Text>
    </View>
    <View style={[list.avatar, { backgroundColor: row.is_me ? theme.ink : theme.cream }]}>
      <Text style={[styles.bold, { color: row.is_me ? theme.card : theme.text }]}>
        {(row.first_name.slice(0, 1) + row.initials) || name.slice(0, 1)}</Text>
    </View>
    <Text style={[styles.bold, { flex: 1 }]}>{name}</Text>
    <Text style={[styles.bold, list.xp]}>{row.xp.toLocaleString(bg ? 'bg-BG' : 'en-US')} XP</Text>
  </View>;
}
export default function League() {
  const { t, language } = useApp();
  const [rows, setRows] = useState<Row[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'soon' | 'error'>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const shown = useRef(false);
  /** `pull`: the user asked (pull to refresh / retry). Otherwise it is the quiet reload on every focus. */
  const load = useCallback(async (pull = false) => {
    if (pull) setRefreshing(true);
    try {
      const { data, error } = await supabase.rpc('weekly_league');
      if (!error) {
        setRows((data ?? []) as Row[]);
        setState('ready');
        shown.current = true;
      } else if (pull || !shown.current) {
        // a failed quiet reload keeps the list already on screen
        setState(error.code === 'PGRST202' || error.code === '42883' ? 'soon' : 'error');
      }
    } catch {
      if (pull || !shown.current) setState('error');
    } finally {
      if (pull) setRefreshing(false);
    }
  }, []);
  // reload whenever the tab is shown, so XP from a lesson just finished appears
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const weekday = new Date(`${sofiaDate(new Date())}T00:00:00Z`).getUTCDay();
  const daysLeft = 7 - (weekday + 6) % 7; // Includes today, until the next Monday in Sofia.
  const bg = language === 'bg';
  return <Screen tab refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}>
    <StatusPill />
    <HeroPanel tone="ink" art={<Shield />}>
      <Text accessibilityRole="header" style={[styles.heading, { color: theme.card }]}>
        {bg ? 'Седмична лига' : 'Weekly league'}</Text>
      <View style={list.deadline}><Ionicons name="clock" size={15} color={theme.onDark} />
        <Text style={[styles.muted, { color: theme.onDark, flexShrink: 1 }]}>{formatDays(language, daysLeft, true)}</Text>
      </View>
    </HeroPanel>
    {state === 'loading' && <Text style={styles.text}>{t('loading')}</Text>}
    {state === 'soon' && <Card><Text style={styles.title}>{t('leagueSoon')}</Text>
      <Text style={styles.muted}>{bg ? 'Скоро ще можеш да следиш напредъка си тук.' :
        'You will be able to follow your progress here soon.'}</Text></Card>}
    {state === 'error' && <Card><Text accessibilityRole="alert" style={styles.text}>{t('error')}</Text>
      <Action label={t('retry')} onPress={() => void load(true)} /></Card>}
    {rows.length > 0 && <>
      <Text accessibilityRole="header" style={styles.title}>{bg ? 'Класиране' : 'Standings'}</Text>
      <Card style={list.card}>
        {rows.map(row => <LeagueRow key={row.place} row={row} language={language} />)}
      </Card>
    </>}
    {state === 'ready' && !rows.length && <Card><Text style={styles.text}>
      {bg ? 'Все още няма участници тази седмица.' : 'No participants this week yet.'}</Text></Card>}
  </Screen>;
}

const list = StyleSheet.create({
  card: { padding: 8, gap: 4 },
  row: { ...styles.row, minHeight: 58, paddingVertical: 8, paddingHorizontal: 8, gap: 8, borderRadius: 12,
    borderWidth: 1, borderColor: 'transparent' },
  me: { backgroundColor: theme.lavender, borderColor: theme.violet },
  rank: { minWidth: 30, minHeight: 30, paddingHorizontal: 3, borderRadius: 15,
    alignItems: 'center', justifyContent: 'center' },
  avatar: { minWidth: 36, minHeight: 36, paddingHorizontal: 3, borderRadius: 18,
    alignItems: 'center', justifyContent: 'center' },
  xp: { fontVariant: ['tabular-nums'], color: theme.ink, flexShrink: 1, textAlign: 'right' },
  deadline: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
});
