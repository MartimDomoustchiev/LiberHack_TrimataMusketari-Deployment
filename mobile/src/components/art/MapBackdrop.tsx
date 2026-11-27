import Svg, { G, Line, Path, Rect } from 'react-native-svg';
import { careerThemes, Theme } from '@/lib/career';
import { BandScene, Landmark } from './scenery/Scenes';

// Stable per-theme offsets keep repeated edge props from lining up mechanically.
function seededOffset(theme: string, band: number) {
  let hash = band + 1;
  for (let i = 0; i < theme.length; i++) hash = (hash * 31 + theme.charCodeAt(i)) >>> 0;
  return (hash % 21) - 10;
}

export function MapBackdrop({ theme, width, height }: { theme: Theme; width: number; height: number }) {
  const { sky, ground, accent } = careerThemes[theme].palette;
  const count = Math.max(1, Math.ceil(height / 360));
  const bandHeight = height / count;
  return <Svg width={width} height={height} viewBox={`0 0 360 ${height}`} preserveAspectRatio="none" style={{ position: 'absolute' }} accessible={false}>
    <Rect width="360" height={height} fill={sky} />
    {Array.from({ length: count }, (_, index) => <G key={index} transform={`translate(0 ${index * bandHeight}) scale(1 ${bandHeight / 320})`}>
      <Path d="M0 260 Q75 225 145 260 Q245 300 360 245 V320 H0 Z" fill={ground} opacity={0.65} />
      <Path d="M0 300 Q80 270 165 300 Q255 325 360 285 V320 H0 Z" fill={accent} opacity={0.1} />
      {index === 0 ? <Landmark theme={theme} color={accent} /> : <G transform={`translate(${seededOffset(theme, index)} 0)`}><BandScene theme={theme} color={accent} variant={index === count - 1 ? 0 : 1} /></G>}
    </G>)}
    {theme === 'architecture' && <G stroke={accent} strokeWidth="0.6" opacity={0.13}>
      {Array.from({ length: 13 }, (_, i) => <Line key={`v${i}`} x1={i * 30} y1="0" x2={i * 30} y2={height} />)}
      {Array.from({ length: Math.ceil(height / 30) }, (_, i) => <Line key={`h${i}`} x1="0" y1={i * 30} x2="360" y2={i * 30} />)}
    </G>}
  </Svg>;
}
