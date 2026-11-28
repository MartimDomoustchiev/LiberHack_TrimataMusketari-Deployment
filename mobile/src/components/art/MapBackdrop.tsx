import { memo } from 'react';
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { careerThemes, type Theme } from '@/lib/career';
import { theme as colors, worldPalettes } from '@/theme';
import { AtlasLandscape } from './scenery/AtlasLandscape';
import { BandScene, Landmark } from './scenery/Scenes';

const Contours = memo(function Contours({ x, y, ink, flip }: {
  x: number; y: number; ink: string; flip: boolean;
}) {
  return <G transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`}
    fill="none" stroke={ink} strokeWidth="1.1" opacity="0.44">
    {[0, 1, 2, 3, 4].map(i => <Path key={i} transform={`translate(0 ${i * 9})`}
      d="M-75 45 C-18 -9 18 -29 63 -16 S117 32 170 4 S254 -21 296 -7" />)}
  </G>;
});

export const MapBackdrop = memo(function MapBackdrop({ theme, width, height, worldIndex = 0 }: {
  theme: Theme; width: number; height: number; worldIndex?: number;
}) {
  const { paper, hill, river } = worldPalettes[worldIndex % worldPalettes.length];
  const { ground, accent } = careerThemes[theme].palette;
  const flip = worldIndex % 2 === 1;
  const gradient = `paper-${theme}-${worldIndex}`;
  const landmarkX = worldIndex % 3 === 0 ? 263 : -12;
  const reliefY = 44 * (worldIndex % 3);
  return <Svg pointerEvents="none" accessible={false} width={width} height={height}
    viewBox="0 0 390 800" preserveAspectRatio="none" style={{ position: 'absolute', top: 0, left: 0 }}>
    <Defs><LinearGradient id={gradient} x1="0%" y1="0%" x2="100%" y2="100%">
      <Stop offset="0" stopColor={paper} /><Stop offset="0.57" stopColor={colors.cream} />
      <Stop offset="1" stopColor={ground} />
    </LinearGradient></Defs>
    <Rect width="390" height="800" fill={`url(#${gradient})`} />
    <G transform={flip ? 'translate(390 0) scale(-1 1)' : undefined}>
      <Path d="M0 73 Q52 63 89 33 T193 0 H0 Z M390 64 Q332 90 319 137 T390 224 Z" fill={hill} opacity="0.26" />
      <Contours x={-86} y={46 + reliefY} ink={hill} flip={false} />
      <Path d="M0 218 Q46 169 85 218 T174 246 Q116 240 75 273 T0 312 Z" fill={hill} opacity="0.31" />
      <Path d="M390 304 Q346 268 308 313 T205 372 Q273 349 306 374 T390 365 Z" fill={hill} opacity="0.40" />
      <Contours x={460} y={344} ink={hill} flip />
      <Path d="M-25 442 C35 405 77 407 102 441 S173 497 220 473 S299 452 324 497 S380 538 415 519"
        stroke={river} strokeWidth="13" fill="none" opacity="0.28" />
      <Path d="M-25 441 C35 404 77 406 102 440 S173 496 220 472 S299 451 324 496 S380 537 415 518"
        stroke={paper} strokeWidth="2" fill="none" opacity="0.77" />
      <Path d="M0 601 Q68 623 108 580 T219 555 Q163 563 152 605 T76 650 L0 671 Z" fill={hill} opacity="0.29" />
      <Contours x={-98} y={644} ink={hill} flip={false} />
      <Path d="M390 638 Q349 617 330 653 T255 713 Q311 686 345 704 T390 713 Z M0 753
        Q71 723 125 758 T246 772 T390 750 V800 H0 Z" fill={hill} opacity="0.39" />
      <AtlasLandscape worldIndex={worldIndex} />
      <G transform={`translate(${landmarkX} ${32 + reliefY}) scale(.38)`} opacity="0.72">
        <Landmark theme={theme} color={accent} />
      </G>
      <G transform="translate(-10 242) scale(.46)" opacity="0.48">
        <BandScene theme={theme} color={accent} variant={worldIndex % 2} />
      </G>
      <G transform="translate(245 507) scale(.48)" opacity="0.50">
        <BandScene theme={theme} color={accent} variant={(worldIndex + 1) % 2} />
      </G>
    </G>
  </Svg>;
});
