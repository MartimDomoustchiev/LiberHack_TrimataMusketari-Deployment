import type { ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { theme } from '@/theme';

/** A framed illustration on the same contour paper as the career map. Text keeps its natural height. */
export function HeroPanel({ tone, art, children }: {
  tone: 'warm' | 'ink' | 'violet'; art: ReactNode; children: ReactNode;
}) {
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 285;
  const fill = {
    warm: [theme.cream, theme.softOrange], ink: [theme.ink, theme.text], violet: [theme.lavender, theme.silverSoft],
  } as const;
  const line = tone === 'ink' ? theme.onDark : tone === 'warm' ? theme.bronze : theme.muted;
  return <LinearGradient colors={fill[tone]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
    style={[hero.surface, compact && hero.stacked]}>
    <Svg accessible={false} width={160} height="100%" viewBox="0 0 160 170" preserveAspectRatio="xMaxYMid slice"
      style={hero.artwork}>
      {[0, 10, 20, 30, 40].map(offset => <Path key={offset}
        transform={`translate(${offset} ${-offset / 2})`}
        d="M-8 185 C-12 139 54 145 45 99 S40 36 93 28 S132 6 130 -20"
        stroke={line} strokeWidth="0.9" fill="none" opacity="0.24" />)}
    </Svg>
    <View style={compact ? hero.stackedCopy : hero.copy}>{children}</View>
    <View style={hero.figure}>{art}</View>
  </LinearGradient>;
}
const hero = StyleSheet.create({
  surface: { minHeight: 144, padding: 20, gap: 12, borderRadius: 20, flexDirection: 'row',
    alignItems: 'center', overflow: 'hidden', borderWidth: 1, borderColor: theme.border },
  stacked: { flexDirection: 'column-reverse', alignItems: 'flex-start' },
  copy: { flex: 1, gap: 6 },
  stackedCopy: { alignSelf: 'stretch', gap: 6 },
  figure: { alignItems: 'center', justifyContent: 'center' },
  artwork: { position: 'absolute', right: 0, top: 0 },
});
