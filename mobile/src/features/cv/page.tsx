import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator, RefreshControl, ScrollView, Text, View,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Action, Card, styles } from '@/components';
import { useApp } from '@/lib/app-context';
import type { BridgeResponse } from '@/lib/bridge';
import { useFeatureStrings } from '@/lib/feature-strings';
import { theme } from '@/theme';
import { loadCv, type CvPageData } from './data';
import { CvIcon, type CvIconName } from './icons';
import { strings } from './strings';

/** A success or error line in the style of the website's status messages. */
export function Notice({ children, error = false }: { children: string; error?: boolean }) {
  return (
    <View accessibilityRole={error ? 'alert' : undefined} accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderRadius: 14,
        paddingHorizontal: 14, paddingVertical: 12,
        backgroundColor: error ? theme.dangerBg : theme.successBg,
      }}>
      <CvIcon name={error ? 'alert' : 'check'} color={error ? theme.danger : theme.success} />
      <Text style={[styles.bold, { flex: 1, fontSize: 14, color: error ? theme.danger : theme.success }]}>
        {children}
      </Text>
    </View>
  );
}

export function Busy({ label }: { label: string }) {
  return (
    <View style={styles.row} accessibilityLiveRegion="polite">
      <ActivityIndicator color={theme.brand} />
      <Text style={[styles.text, { flex: 1 }]}>{label}</Text>
    </View>
  );
}

/** Card title with a soft icon tile, like the website's IconTile + heading. */
export function CardTitle({ icon, children }: { icon: CvIconName; children: string }) {
  return (
    <View style={styles.row}>
      <View style={{
        width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
        backgroundColor: theme.softOrange,
      }}>
        <CvIcon name={icon} />
      </View>
      <Text accessibilityRole="header" style={[styles.title, { flex: 1 }]}>{children}</Text>
    </View>
  );
}

/**
 * Runs one bridge call at a time and shows its error inline. The result is ignored when the screen
 * lost focus meanwhile, so a slow reply never navigates from a different screen.
 */
export function useSubmission() {
  const active = useRef(false);
  const locked = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  useFocusEffect(useCallback(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []));

  async function submit(request: () => Promise<BridgeResponse>) {
    if (locked.current) return;
    locked.current = true;
    setPending(true);
    setError('');
    try {
      const result = await request();
      if (!active.current) return;
      if (result.kind === 'error') setError(result.message);
      return result;
    } finally {
      locked.current = false;
      setPending(false);
    }
  }
  return { pending, error, setError, submit };
}

type PageProps = {
  title: string;
  /** When this changes to a non-empty value the screen scrolls to the top, where notices appear. */
  topSignal?: string;
  children: (data: CvPageData, reload: () => Promise<void>) => ReactNode;
};

/** Loads the CV whenever the screen gains focus, keeping the last copy on screen while it refreshes. */
export function CvPage({ title, topSignal, children }: PageProps) {
  const { session } = useApp();
  const userId = session?.user.id;
  const s = useFeatureStrings(strings);
  const insets = useSafeAreaInsets();
  const [record, setRecord] = useState<{ owner: string; data: CvPageData }>();
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(0);
  const scroller = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    if (topSignal) scroller.current?.scrollTo({ y: 0, animated: true });
  }, [topSignal]);

  const load = useCallback(async () => {
    if (!userId) return;
    const call = ++latest.current;
    setFailed(false);
    try {
      const data = await loadCv(userId);
      if (call === latest.current) setRecord({ owner: userId, data });
    } catch {
      if (call === latest.current) setFailed(true);
    }
  }, [userId]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { latest.current += 1; };
  }, [load]));

  async function pull() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const data = record && record.owner === userId ? record.data : undefined;
  let content: ReactNode = <Busy label={s.loading} />;
  if (failed && !data) {
    content = (
      <Card>
        <Notice error>{s.loadError}</Notice>
        <Action label={s.retry} onPress={() => void load()} />
      </Card>
    );
  } else if (data) {
    content = children(data, load);
  }

  return (
    <>
      <Stack.Screen options={{ title }} />
      <ScrollView ref={scroller} style={{ flex: 1 }} keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} automaticallyAdjustKeyboardInsets
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void pull()}
          tintColor={theme.brand} colors={[theme.brand]} />}
        contentContainerStyle={[styles.screen, { paddingLeft: 20 + insets.left, paddingRight: 20 + insets.right,
          paddingBottom: insets.bottom + 24 }]}>
        {content}
      </ScrollView>
    </>
  );
}
