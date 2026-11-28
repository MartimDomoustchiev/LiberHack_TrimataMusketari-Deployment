import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { styles } from '@/components';
import { Ionicons } from '@/components/icons';
import { theme } from '@/theme';
import type { LearnWorld } from './learn-map';
import type { LearnMapStrings } from './learn-strings';
import type { World } from './model';
import type { MapStrings } from './strings';

export const WorldBanner = memo(function WorldBanner({ world, active, s, learnS, showChapter = true, engraved = true }: {
  world: World | LearnWorld; active: boolean; s: MapStrings; learnS: LearnMapStrings;
  showChapter?: boolean; engraved?: boolean;
}) {
  const { step, completed, lessons } = world;
  const text = active ? theme.card : theme.ink;
  const detail = active ? theme.onDark : theme.muted;
  const soon = lessons[0]?.state === 'soon';
  const learn = 'chapter' in world;
  const chapter = learn && showChapter && world.chapter.first ? world.chapter : null;
  const flag = learn && step.done ? active ? theme.gold : theme.goldInk : detail;
  return <View style={banner.wrap}>
    {chapter && <View style={banner.chapter}>
      <Text style={banner.level}>{learnS.levels[chapter.level]}</Text>
      <Text accessibilityRole="header" style={styles.title}>{chapter.title}</Text>
    </View>}
    <View style={[banner.card, { backgroundColor: active ? theme.orange : theme.card }]}>
      {engraved && <Svg width={112} height="100%" viewBox="0 0 112 100" preserveAspectRatio="none"
        style={banner.engraving} accessible={false}>
        {[0, 12, 24, 36, 48].map(i => <Path key={i}
          d={`M${15 + i} -14 C${-21 + i} 32 ${98 + i} 28 ${57 + i} 80 T${77 + i} 120`}
          fill="none" stroke={text} strokeWidth="1" opacity={active ? 0.09 : 0.06} />)}
      </Svg>}
      <View style={banner.meta}>
        <View style={banner.stage}><Ionicons name={step.done ? 'checkmark-circle' : 'flag'} size={15} color={flag} />
          <Text style={[banner.kicker, { color: detail }]}>{s.stage(step.position).toLocaleUpperCase()}</Text>
        </View>
        <Text style={[banner.count, { color: detail }]}>{soon ? s.state.soon : s.progress(completed, lessons.length)}</Text>
      </View>
      <Text accessibilityRole="header" style={[styles.title, { color: text }]}>{step.title}</Text>
      <View style={[banner.track, { backgroundColor: active ? theme.ember : theme.softOrange }]}>
        <View style={[banner.fill, { backgroundColor: active ? theme.softOrange : theme.orange, width: `${lessons.length ? 100 * completed / lessons.length : 0}%` }]} />
      </View>
    </View>
  </View>;
});

const banner = StyleSheet.create({
  wrap: { backgroundColor: theme.background, paddingHorizontal: 20, paddingVertical: 8 },
  chapter: { paddingVertical: 10, paddingHorizontal: 16, gap: 3, marginBottom: 6,
    backgroundColor: theme.softOrange, borderRadius: 18 },
  level: { fontFamily: 'Onest_700Bold', fontSize: 12, color: theme.ember },
  card: { borderRadius: 18, paddingVertical: 12, paddingHorizontal: 16, gap: 7, overflow: 'hidden',
    borderWidth: 1, borderColor: theme.border },
  engraving: { position: 'absolute', right: 0, top: 0 },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  stage: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kicker: { fontFamily: 'Onest_700Bold', fontSize: 11, letterSpacing: 1.4 },
  count: { fontFamily: 'Onest_600SemiBold', fontSize: 12, fontVariant: ['tabular-nums'] },
  track: { height: 3, borderRadius: 3, overflow: 'hidden', marginTop: 2 },
  fill: { height: '100%', borderRadius: 3 },
});
