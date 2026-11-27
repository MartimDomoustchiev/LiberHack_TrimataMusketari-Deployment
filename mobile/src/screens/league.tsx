import { useEffect, useState } from 'react';
import { Button } from 'react-native';
import { useApp } from '@/lib/app-context';
import { calculateProgress } from '@/lib/progress';
import { supabase } from '@/lib/supabase';
import { Heading, Label, Screen, Status } from '@/lib/ui';
type Row = { position: number; first_name: string; initials: string; xp: number; is_me: boolean };
export default function League() { const { data, t } = useApp(); const [rows, setRows] = useState<Row[]>([]); const [state, setState] = useState<'loading' | 'ready' | 'soon' | 'error'>('loading'); const [attempt, setAttempt] = useState(0);
  useEffect(() => { let active = true; setState('loading'); void supabase.rpc('weekly_league').then(({ data: result, error }) => { if (!active) return; if (error) setState(error.code === 'PGRST202' || error.code === '42883' ? 'soon' : 'error'); else { setRows((result ?? []) as Row[]); setState('ready'); } }, () => { if (active) setState('error'); }); return () => { active = false; }; }, [attempt]);
  return <Screen><Status /><Heading>{t('league')}</Heading>{data && <Label>{t('weeklyXp')}: {calculateProgress(data).weeklyXp}</Label>}{state === 'loading' && <Label>{t('loading')}</Label>}{state === 'soon' && <Label>{t('leagueSoon')}</Label>}{state === 'error' && <><Label>{t('error')}</Label><Button title={t('retry')} onPress={() => setAttempt(attempt + 1)} /></>}{rows.map(row => <Label key={row.position}>{row.position}. {row.first_name} {row.initials} {row.is_me ? '★' : ''} — {row.xp} XP</Label>)}</Screen>; }
