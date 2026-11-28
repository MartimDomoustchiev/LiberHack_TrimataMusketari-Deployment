import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { LeagueStanding } from './model';

export function useWeeklyLeague() {
  const [rows, setRows] = useState<LeagueStanding[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'soon' | 'error'>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const shown = useRef(false);
  /** `pull`: the user asked (pull to refresh / retry). Otherwise it is the quiet reload on every focus. */
  const load = useCallback(async (pull = false) => {
    if (pull) setRefreshing(true);
    try {
      const { data, error } = await supabase.rpc('weekly_league');
      if (!error) {
        setRows((data ?? []) as LeagueStanding[]);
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
  // reload whenever the screen is shown, so XP from a lesson just finished appears
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  return { rows, state, refreshing, load };
}
