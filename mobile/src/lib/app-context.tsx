import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppData, loadData, setStepDone } from '@/lib/data';
import { Language, TranslationKey, translations } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

type Context = {
  session: Session | null;
  data: AppData | null;
  loading: boolean;
  refreshing: boolean;
  error: boolean;
  refresh: () => Promise<void>;
  toggleStep: (id: string, done: boolean) => Promise<void>;
  language: Language;
  setLanguage: (language: Language) => Promise<void>;
  t: (key: TranslationKey) => string;
};
const AppContext = createContext<Context | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [data, setData] = useState<AppData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [language, setLanguageState] = useState<Language>('bg');
  const [ready, setReady] = useState(false);
  const loadedUser = useRef<string | null>(null);
  const userId = session?.user.id;

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem('language').then(value => {
      if (alive && (value === 'bg' || value === 'en')) setLanguageState(value);
    }).catch(() => {});
    supabase.auth.getSession().then(({ data: result, error: authError }) => {
      if (alive) {
        setSession(result.session);
        setError(Boolean(authError));
        setReady(true);
      }
    }).catch(() => {
      if (alive) { setError(true); setReady(true); }
    });
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, next) => {
      if (alive) { setSession(next); setReady(true); }
    });
    return () => { alive = false; subscription.subscription.unsubscribe(); };
  }, []);

  const refresh = useCallback(async () => {
    if (!userId) {
      loadedUser.current = null;
      setData(null);
      setLoading(false);
      return;
    }
    const initial = loadedUser.current !== userId;
    if (initial) setLoading(true);
    else setRefreshing(true);
    setError(false);
    try {
      const result = await loadData(userId);
      setData(result);
      loadedUser.current = userId;
    } catch {
      setError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId]);
  useEffect(() => { if (ready) void refresh(); }, [ready, refresh]);

  async function toggleStep(id: string, done: boolean) {
    setData(previous => previous && {
      ...previous,
      steps: previous.steps.map(step => step.id === id ? { ...step, done } : step),
    });
    try {
      await setStepDone(id, done);
    } catch (failure) {
      setData(previous => previous && {
        ...previous,
        steps: previous.steps.map(step => step.id === id ? { ...step, done: !done } : step),
      });
      throw failure;
    }
  }
  async function setLanguage(value: Language) {
    setLanguageState(value);
    await AsyncStorage.setItem('language', value);
  }
  return (
    <AppContext.Provider value={{
      session, data, loading: !ready || loading, refreshing, error, refresh, toggleStep,
      language, setLanguage, t: key => translations[language][key],
    }}>
      {children}
    </AppContext.Provider>
  );
}
export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error('Missing AppProvider');
  return value;
}
