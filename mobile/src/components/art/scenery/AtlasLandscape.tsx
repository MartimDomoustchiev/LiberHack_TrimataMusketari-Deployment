import { memo } from 'react';
import { Defs, Ellipse, G, Path, Use } from 'react-native-svg';

import { worldPalettes } from '@/theme';

type Ink = typeof worldPalettes[number];

function Grove({ id, ink }: { id: string; ink: Ink }) {
  return <G id={id}>
    {[[4, 4, .7], [17, 1, .86], [31, 3, 1.08], [45, 4, .75], [9, 12, .87], [28, 14, .94]].map(([tx, ty, s]) =>
      <G key={tx} transform={`translate(${tx} ${ty}) scale(${s})`}>
        <Ellipse cx="3" cy="2" rx="8" ry="2.4" fill={ink.shade} opacity="0.20" />
        <Path d="M0 2 V-11" stroke={ink.shade} strokeWidth="1.6" />
        <Path d="M0 -32 L-6 -18 L-3 -19 L-9 -8 L-5 -10 L-11 -2 Q-1 2 10 -2 L4 -11 L8 -8 L3 -19 L5 -17 Z"
          fill={ink.leaf} />
        <Path d="M0 -32 L5 -17 L3 -19 L8 -8 L4 -11 L10 -2 Q5 0 1 0 Z" fill={ink.shade} opacity="0.45" />
      </G>)}
  </G>;
}

/** Small engraved landscape vignettes leave the middle of the page open for the route. */
export const AtlasLandscape = memo(function AtlasLandscape({ worldIndex }: { worldIndex: number }) {
  const ink = worldPalettes[worldIndex % worldPalettes.length];
  const offset = 14 * (worldIndex % 3);
  const grove = `grove-${worldIndex}`;
  return <G opacity="0.8">
    <Defs><Grove id={grove} ink={ink} /></Defs>
    <G transform={`translate(-12 ${112 + offset})`}>
      <Path d="M0 76 L39 42 L51 48 L88 17 L139 74 Q100 61 82 75 Q37 83 0 83 Z" fill={ink.hill} />
      <Path d="M50 72 L88 17 L104 46 L91 40 L87 45 L79 40 Z" fill={ink.shade} opacity="0.38" />
      <Path d="M67 39 L88 17 L101 32 L94 31 L89 27 L83 34 L80 32 Z" fill="#fbf8f0" />
      <Path d="M0 83 Q39 63 72 75 Q91 82 119 74 M0 89 Q42 72 68 80" stroke={ink.leaf}
        strokeWidth="1" fill="none" />
    </G>
    <Use href={`#${grove}`} transform={`translate(2 ${195 + offset}) scale(.72)`} />
    <Use href={`#${grove}`} transform="translate(343 332) scale(.84)" />
    <Use href={`#${grove}`} transform="translate(-12 579) scale(.85)" />
    <Use href={`#${grove}`} transform={`translate(319 ${722 - offset}) scale(.72)`} />
    <G transform="translate(291 479) rotate(-24)">
      <Path d="M-7 -18 L7 -18 L7 18 L-7 18 Z" fill={ink.hill} stroke={ink.shade} strokeWidth="1.2" />
      <Path d="M-7 -12 H7 M-7 -6 H7 M-7 0 H7 M-7 6 H7 M-7 12 H7" stroke={ink.shade} opacity="0.6" />
      <Path d="M-9 -19 V19 M9 -19 V19" stroke={ink.shade} strokeWidth="2" strokeLinecap="round" />
    </G>
  </G>;
});
