import { theme } from '@/theme';
import Svg, { Path } from 'react-native-svg';

/** Icons the quiz needs beyond src/components/icons.tsx, in the same 24px, 1.8 stroke style. */
const PATHS = {
  close: 'M6 6 L18 18 M18 6 L6 18',
  check: 'M5 12.5 L10 17.5 L19 7',
  lock: 'M7 10 V7 A5 5 0 0 1 17 7 V10 M6 10 H18 V21 H6 Z M12 14 V17',
  play: 'M8 5.5 V18.5 L18.5 12 Z',
  star: 'M12 2.8 L14.7 8.6 L21 9.3 L16.3 13.6 L17.6 19.9 L12 16.7 L6.4 19.9 L7.7 13.6 L3 9.3 L9.3 8.6 Z',
  heart: 'M12 20.6 L10.7 19.4 C5.6 14.8 2.5 12 2.5 8.4 C2.5 5.6 4.7 3.4 7.5 3.4 C9.1 3.4 10.7 4.2 12 5.4 '
    + 'C13.3 4.2 14.9 3.4 16.5 3.4 C19.3 3.4 21.5 5.6 21.5 8.4 C21.5 12 18.4 14.8 13.3 19.4 Z',
  bolt: 'M13 2 L5 14 H11 L10 22 L19 10 H13 Z',
  target: 'M12 3 A9 9 0 1 0 12 21 A9 9 0 1 0 12 3 M12 8 A4 4 0 1 0 12 16 A4 4 0 1 0 12 8',
} as const;

export type QuizIconName = keyof typeof PATHS;

export function QuizIcon({ name, size = 20, color, filled = false, strokeWidth = 1.8 }: {
  name: QuizIconName; size?: number; color: string; filled?: boolean; strokeWidth?: number;
}) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
    <Path d={PATHS[name]} fill={filled ? color : 'none'} stroke={color} strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}

/** Gold for perfect lessons (the same gold as first place in the league). */
export const GOLD = theme.gold;
export const GOLD_SOFT = theme.goldSoft;
export const GOLD_INK = theme.goldInk;
