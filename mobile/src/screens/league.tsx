import { Ionicons } from '@/components/icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Action, Card, Screen, StatusPill, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import { formatDays } from '@/lib/i18n';
import { sofiaDate } from '@/lib/progress';
import { supabase } from '@/lib/supabase';
import { theme } from '@/theme';

type Row = { place: number; first_name: string; initials: string; xp: number; is_me: boolean };
function Shield() {
  return <Svg width={66} height={76} viewBox="0 0 66 76">
    <Path d="M33 3 L60 13 V37 C60 52 48 65 33 72 C18 65 6 52 6 37 V13 Z"
      fill={theme.orange} stroke={theme.brand} strokeWidth={3} />
    <Path d="M33 19 L37 29 L48 30 L40 37 L42 48 L33 42 L24 48 L26 37 L18 30 L29 29 Z"
      fill="#fff1d4" />
  </Svg>;
}
function LeagueRow({ row, language }: { row: Row; language: string }) {
  const colors = ['#eadcf8', '#dcebf5', '#f8e5d8', '#e2efdf'];
  const hash = [...row.first_name].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const badge = ['#e9b23f', '#c5c8d0', '#d9915b'][row.place - 1];
  return <View style={{ ...styles.row, padding: 10, minHeight: 62, borderRadius: 14,
    backgroundColor: row.is_me ? theme.lavender : theme.card }}>
    <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: badge || 'transparent',
      alignItems: 'center', justifyContent: 'center' }}><Text style={styles.bold}>{row.place}</Text></View>
    <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: colors[hash % colors.length],
      alignItems: 'center', justifyContent: 'center' }}>
      <Text style={styles.bold}>{row.first_name.slice(0, 1)}{row.initials}</Text></View>
    <Text style={{ ...styles.bold, flex: 1 }} numberOfLines={1}>
      {row.is_me ? (language === 'bg' ? 'Ти' : 'You') : `${row.first_name} ${row.initials}${row.initials ? '.' : ''}`}
    </Text><Text style={{ ...styles.bold, color: theme.success }}>{row.xp} XP</Text>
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
  const daysLeft = (7 - weekday) % 7;
  return <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}>
    <StatusPill /><Text style={styles.heading}>{t('league')}</Text>
    <Card style={{ backgroundColor: theme.lavender, flexDirection: 'row', alignItems: 'center' }}>
      <Shield /><View style={{ flex: 1 }}><Text style={styles.title}>
        {language === 'bg' ? 'Седмична лига' : 'Weekly league'}</Text>
        <Text style={styles.muted}>{formatDays(language, daysLeft, true)}</Text>
      </View>
    </Card>
    {state === 'loading' && <Text style={styles.text}>{t('loading')}</Text>}
    {state === 'soon' && <Card style={{ alignItems: 'center', padding: 32 }}><Shield />
      <Text style={styles.title}>{t('leagueSoon')}</Text>
      <Text style={styles.muted}>{language === 'bg' ? 'Скоро ще можеш да следиш напредъка си тук.' :
        'You will be able to follow your progress here soon.'}</Text></Card>}
    {state === 'error' && <Card><Text style={styles.text}>{t('error')}</Text>
      <Action label={t('retry')} onPress={() => void load(true)} /></Card>}
    {rows.map((row, index) => <View key={row.place}>
      {rows.length >= 8 && (index === 0 || index === rows.length - 2) &&
        <View style={{ ...styles.row, padding: 10, borderRadius: 12,
          backgroundColor: index === 0 ? theme.successBg : theme.dangerBg }}>
          <Ionicons name={index === 0 ? 'arrow-up' : 'arrow-down'} size={18}
            color={index === 0 ? theme.success : theme.danger} />
          <Text style={{ ...styles.bold, color: index === 0 ? theme.success : theme.danger }}>
            {index === 0 ? (language === 'bg' ? 'Зона за повишение' : 'Promotion zone') :
              (language === 'bg' ? 'Зона за понижение' : 'Demotion zone')}</Text>
        </View>}
      <LeagueRow row={row} language={language} />
    </View>)}
  </Screen>;
}
