import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  AccessibilityInfo, ScrollView, StyleSheet, Text, useWindowDimensions, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Action, Card, Mark, StatusPill, styles } from '@/components';
import { NotificationBell } from '@/features/hub/NotificationBell';
import LearnHome from '@/features/learn/LearnHome';
import { InternshipsMapCard } from '@/features/internships/map-card';
import { endSpace } from '@/features/map/layout';
import { buildPath, type Stop } from '@/features/map/model';
import { strings } from '@/features/map/strings';
import { useMapScroll } from '@/features/map/useMapScroll';
import { WorldBanner } from '@/features/map/WorldBanner';
import { WorldTrail } from '@/features/map/WorldTrail';
import { useApp } from '@/lib/app-context';
import { careerTheme } from '@/lib/career';
import { theme } from '@/theme';

function useMotion() {
  const [motion, setMotion] = useState(false);
  useEffect(() => {
    let active = true;
    const change = (reduce: boolean) => { if (active) setMotion(!reduce); };
    void AccessibilityInfo.isReduceMotionEnabled().then(change).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', change);
    return () => { active = false; subscription.remove(); };
  }, []);
  return motion;
}

function MapScreen() {
  const { data, language, t, refresh, error } = useApp();
  const s = strings[language];
  const insets = useSafeAreaInsets();
  const { fontScale, height } = useWindowDimensions();
  const row = Math.round(128 * Math.max(1, fontScale));
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [selected, setSelected] = useState<Stop | null>(null);
  const motion = useMotion();
  const { worlds, current } = useMemo(() => buildPath(data?.steps ?? [], data?.quiz ?? null), [data?.steps, data?.quiz]);
  const last = worlds[worlds.length - 1];
  const target = current ?? (last ? { stepId: last.step.id, index: last.lessons.length } : null);
  const { scroll, scrollY, inspecting, onOffset, onBanner, onSize, onDetails } =
    useMapScroll(target, row, size.height, data?.path?.id);
  const [focused, setFocused] = useState(false);
  const onClose = useCallback(() => { inspecting.current = false; setSelected(null); }, [inspecting]);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => { setFocused(false); onClose(); };
  }, [onClose]));
  const onSelect = useCallback((stepId: string, index: number) => {
    setSelected(previous => previous?.stepId === stepId && previous.index === index ? null : { stepId, index });
  }, []);
  useLayoutEffect(() => { inspecting.current = !!selected; }, [inspecting, selected]);
  const sticky = useMemo(() => worlds.map((_, i) => i * 2), [worlds]);
  const career = careerTheme(data?.path?.dream ?? '');
  const currentWorld = current ? worlds.findIndex(w => w.step.id === current.stepId) : worlds.length;
  if (!data) return null;

  // On a short viewport or with large accessibility text the chrome scrolls away with the map.
  const scrollHeader = height < 580 || fontScale > 1.4;
  // Background taps dismiss the card. The header's links and the card's close button keep their own roles.
  const dismissBackground = { onStartShouldSetResponder: () => !!selected, onResponderRelease: onClose };
  const header = <View {...dismissBackground} style={map.header}>
    <StatusPill />
    <View style={map.identity}><Mark size={32} /><View style={map.name}>
      <Text accessibilityRole="header" style={styles.heading}>OneForAll</Text>
      {!!data.path && <Text style={styles.muted}>{data.path.dream}</Text>}
    </View><NotificationBell /></View>
    <InternshipsMapCard />
    {error && <Card><Text accessibilityRole="alert" style={styles.text}>{t('error')}</Text>
      <Action secondary label={t('retry')} onPress={() => void refresh()} /></Card>}
  </View>;

  const sections = worlds.flatMap((world, i) => {
    const id = world.step.id;
    const active = i === currentWorld;
    const currentIndex = active && current ? current.index : -1;
    return [
      <View key={`banner-${id}`} {...dismissBackground} onLayout={e => onBanner(id, e.nativeEvent.layout.height)}>
        <WorldBanner world={world} active={active} s={s} />
      </View>,
      <WorldTrail key={id} world={world} worldIndex={i} width={size.width} row={row}
        currentIndex={currentIndex} solidCount={i < currentWorld ? world.lessons.length + 2 : currentIndex + 1}
        tailSpace={i === worlds.length - 1 && target?.stepId === id ? endSpace(target.index, row, size.height) : 0}
        finalWorld={i === worlds.length - 1} selected={selected?.stepId === id ? selected.index : -1}
        motion={motion && focused} career={career} s={s} onSelect={onSelect} onClose={onClose}
        onOffset={onOffset} onDetails={onDetails} />,
    ];
  });
  return <View style={[map.root, {
    paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right,
  }]}>
    {!scrollHeader && header}
    <ScrollView ref={scroll} style={map.scroll} contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false}
      onLayout={e => {
        const { width, height: viewport } = e.nativeEvent.layout;
        setSize(old => old.width === width && old.height === viewport ? old : { width, height: viewport });
      }}
      onScroll={e => { scrollY.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={32}
      onContentSizeChange={onSize} showsVerticalScrollIndicator={false}
      stickyHeaderIndices={size.width && worlds.length && !scrollHeader ? sticky : undefined}>
      {/* no empty placeholder before the sections: react-native-web counts `false` children, which shifted
          the sticky indices by one there (the trails stuck instead of the banners) */}
      {scrollHeader ? [<View key="map-header">{header}</View>, ...(size.width > 0 ? sections : [])]
        : size.width > 0 ? sections : null}
      {!worlds.length && <View style={map.empty}><Card>
        <Mark size={44} /><Text style={styles.text}>{t('noPath')}</Text>
        <Action label={t('createPath')} onPress={() => router.push('/path')} />
      </Card></View>}
    </ScrollView>
  </View>;
}

const map = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.background },
  scroll: { flex: 1 },
  header: { paddingHorizontal: 20, paddingTop: 8, gap: 8 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 2 },
  name: { flex: 1, gap: 1 },
  empty: { padding: 20 },
});

/** Home tab: the v3 learning path (chapters and lessons) for a user who has one, otherwise the quiz map as before. */
export default function HomeScreen() {
  const { data } = useApp();
  return data?.learn ? <LearnHome /> : <MapScreen />;
}
