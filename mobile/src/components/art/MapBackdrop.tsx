import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';
import { careerThemes, Theme } from '@/lib/career';

type SceneryProps = { theme: Theme; accent: string };

function Trees({ color }: { color: string }) {
  return <G fill={color} opacity={0.65}>{[20, 48, 298, 329].map((x, i) =>
    <G key={x}><Rect x={x} y={232 + i % 2 * 8} width="3" height="26" />
      <Circle cx={x + 1} cy={229 + i % 2 * 8} r="11" /></G>)}</G>;
}

function Buildings({ theme, accent }: SceneryProps) {
  const city = ['tech', 'business', 'media'].includes(theme);
  if (city) return <G fill={accent} opacity={0.22}>
    <Path d="M8 245 V167 H42 V139 H70 V245 M77 245 V124 H113 V245 M229 245 V151 H257 V116 H289 V245 M298 245 V173 H340 V245 Z" />
    <G fill="#fff" opacity={0.8}>{[87, 100, 239, 253, 267, 281, 310, 324].map(x =>
      [170, 187, 204, 221].map(y => <Rect key={`${x}-${y}`} x={x} y={y} width="4" height="6" />))}</G>
    {theme === 'business' && <Path d="M25 245 Q90 188 160 245 M25 245 H160 M45 230 V245 M75 216 V245 M105 218 V245 M135 230 V245" fill="none" stroke={accent} strokeWidth="2" />}
    {theme === 'media' && <Path d="M182 245 L193 122 L205 245 M185 175 H202 M190 143 H198 M193 122 V104 M181 116 Q193 103 205 116" fill="none" stroke={accent} strokeWidth="2" />}
  </G>;
  if (theme === 'design' || theme === 'general') return null;
  return <G fill={accent} opacity={0.24}>
    {theme === 'architecture' && <G><Path d="M24 245 V160 H93 V245 M247 245 V140 H320 V245" /><Path d="M55 160 V105 H153 M116 105 L105 115 M132 105 V150 M262 140 V95 H340 M310 95 V137" fill="none" stroke={accent} strokeWidth="2" /></G>}
    {theme === 'health' && <G><Rect x="31" y="177" width="78" height="68" rx="3" /><Path d="M62 188 H78 V199 H89 V214 H78 V225 H62 V214 H51 V199 H62 Z" fill="#fff" /></G>}
    {theme === 'culinary' && <G><Path d="M20 245 V190 L59 164 L99 190 V245 M36 178 V152 H47 V172 M248 245 V193 H329 V245" /><Path d="M248 193 H329 L320 208 H257 Z" fill="#fff" /><Path d="M270 193 V208 M297 193 V208" stroke={accent} strokeWidth="5" /></G>}
    {theme === 'science' && <G><Path d="M21 245 V198 Q21 160 63 160 Q105 160 105 198 V245 Z M245 245 V186 H327 V245 Z" /><Path d="M63 160 V145 M45 165 L63 145 L81 165" fill="none" stroke={accent} strokeWidth="2" /></G>}
    {theme === 'education' && <G><Path d="M22 245 V188 L67 166 L112 188 V245 M246 245 V151 H301 V245 M240 151 L273 128 L307 151 Z" /><Circle cx="273" cy="171" r="10" fill="#fff" /><Path d="M273 164 V171 L279 174" fill="none" stroke={accent} strokeWidth="2" /></G>}
    {theme === 'law' && <G><Path d="M23 190 L71 161 L119 190 Z M26 230 H116 V237 H26 Z M18 240 H124 V245 H18 Z" /><Path d="M37 193 H47 V228 H37 Z M58 193 H68 V228 H58 Z M79 193 H89 V228 H79 Z M100 193 H110 V228 H100 Z" /></G>}
    {theme === 'media' && <Rect x="25" y="180" width="80" height="65" />}
  </G>;
}

function SkyDetails({ theme, accent }: SceneryProps) {
  if (theme === 'architecture') return <G stroke={accent} strokeWidth="0.5" opacity={0.12}>
    {[30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map(x => <Line key={x} x1={x} y1="0" x2={x} y2="160" />)}
    {[30, 60, 90, 120, 150].map(y => <Line key={y} x1="0" y1={y} x2="360" y2={y} />)}</G>;
  if (theme === 'tech') return <G fill="none" stroke={accent} strokeWidth="1" opacity={0.2}>
    <Path d="M15 70 H75 L90 55 H140 M220 75 H270 L285 60 H345 M15 98 H55 L70 83 H105" />
    <Circle cx="140" cy="55" r="3" /><Circle cx="220" cy="75" r="3" /></G>;
  if (theme === 'design') return <G fill="none" stroke={accent} strokeWidth="2" opacity={0.16}>
    <Circle cx="65" cy="65" r="22" /><Circle cx="291" cy="100" r="12" /><Path d="M165 45 A28 28 0 0 1 193 73 M239 50 L257 32 L275 50" /></G>;
  if (theme === 'science') return <G fill={accent} opacity={0.25}>{[45, 110, 180, 255, 320].map((x, i) =>
    <Circle key={x} cx={x} cy={35 + i % 2 * 25} r="2" />)}</G>;
  return null;
}

export function MapBackdrop({ theme, width, height }: { theme: Theme; width: number; height: number }) {
  const { sky, ground, accent } = careerThemes[theme].palette;
  const layers = Math.ceil(height / 300);
  return <Svg width={width} height={height} viewBox={`0 0 360 ${height}`} preserveAspectRatio="none"
    style={{ position: 'absolute' }} accessible={false}>
    <Rect width="360" height={height} fill={sky} />
    <SkyDetails theme={theme} accent={accent} />
    <Path d="M0 220 L65 135 L105 180 L160 95 L225 178 L275 125 L360 220 V300 H0 Z" fill={ground} opacity="0.48" />
    <Buildings theme={theme} accent={accent} />
    <Rect y="280" width="360" height={Math.max(0, height - 280)} fill={ground} opacity="0.35" />
    {Array.from({ length: layers }, (_, i) => <G key={i} transform={`translate(0 ${i * 300})`}>
      <Path d="M0 250 Q70 190 150 245 Q235 290 360 215 V300 H0 Z" fill={ground} opacity="0.55" />
      <Path d="M0 282 Q90 236 185 280 Q260 315 360 263 V300 H0 Z" fill={accent} opacity="0.07" />
      <Trees color={ground} />
      {theme === 'general' && <Path d="M120 285 Q180 265 245 285 Q185 299 120 285" fill="#abcbd2" opacity="0.5" />}
    </G>)}
  </Svg>;
}
