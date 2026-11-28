import { memo, useId } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { Ionicons } from './icons';
import { theme } from '@/theme';

export type Metal = 'gold' | 'silver' | 'stone';

const metals = {
  gold: [theme.goldSoft, theme.gold, theme.goldInk],
  silver: [theme.card, theme.silver, theme.text],
  stone: [theme.background, theme.border, theme.muted],
};

/** Struck rim, inset field and a pair of engraved branches around the central device. */
export const Medallion = memo(function Medallion({ icon, metal = 'gold', size = 72 }: {
  icon: string; metal?: Metal; size?: number;
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [light, edge, ink] = metals[metal];
  return <View pointerEvents="none" style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <Svg width={size} height={size} viewBox="0 0 80 80" style={{ position: 'absolute' }} accessible={false}>
      <Defs><LinearGradient id={id} x1="15%" x2="85%" y1="0%" y2="100%">
        <Stop offset="0" stopColor={light} /><Stop offset="0.42" stopColor={edge} />
        <Stop offset="0.68" stopColor={light} /><Stop offset="1" stopColor={edge} />
      </LinearGradient></Defs>
      <Circle cx="40" cy="41" r="37" fill={edge} stroke={ink} strokeWidth="1" />
      <Circle cx="40" cy="38.5" r="36.5" fill={`url(#${id})`} stroke={edge} />
      <Circle cx="40" cy="38.5" r="31" fill={light} stroke={ink} strokeWidth="0.8" />
      <Path d="M15 37 A25 25 0 0 0 33 62 M65 37 A25 25 0 0 1 47 62
        M17 46 l-4 -3 m6 9 l-5 -2 m9 7 l-5 -1 m10 4 l-5 0
        M63 46 l4 -3 m-6 9 l5 -2 m-9 7 l5 -1 m-10 4 l5 0"
        fill="none" stroke={ink} strokeWidth="1.3" strokeLinecap="round" opacity="0.7" />
      <Path d="M40 12 l2 3 -2 3 -2 -3 Z M38 63 h4" stroke={ink} strokeWidth="0.7" fill={ink} />
    </Svg>
    <Ionicons name={icon} size={Math.round(size * 0.37)} color={ink} />
  </View>;
});
