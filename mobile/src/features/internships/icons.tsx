import Svg, { Path } from 'react-native-svg';

/** Line icons this feature needs beyond src/components/icons.tsx, drawn in the same 24px, 1.8 stroke style. */
const PATHS = {
  bookmark: 'M6 3 H18 V21 L12 16 L6 21 Z',
  search: 'M11 4 A7 7 0 1 0 11 18 A7 7 0 1 0 11 4 M16 16 L21 21',
  close: 'M6 6 L18 18 M18 6 L6 18',
  chevron: 'M9 5 L16 12 L9 19',
  chevronDown: 'M5 9 L12 16 L19 9',
  sparkles: 'M12 3 L13.8 9.2 L20 11 L13.8 12.8 L12 19 L10.2 12.8 L4 11 L10.2 9.2 Z M19 3 V7 M17 5 H21',
  check: 'M5 12 L10 17 L19 7',
  checkCircle: 'M8 12 L11 15 L16 9 M12 2 A10 10 0 1 0 12 22 A10 10 0 1 0 12 2',
  verified: 'M12 2 L14.5 4.5 L18 4 L18.5 7.5 L21 10 L19.5 13 L20 16.5 L16.5 17.5 L14.5 20.5 L12 19 '
    + 'L9.5 20.5 L7.5 17.5 L4 16.5 L4.5 13 L3 10 L5.5 7.5 L6 4 L9.5 4.5 Z M8.5 12 L11 14.5 L15.5 9.5',
  pin: 'M12 21 C7 15 5 12 5 9 A7 7 0 0 1 19 9 C19 12 17 15 12 21 Z M12 6.5 A2.5 2.5 0 1 0 12 11.5 '
    + 'A2.5 2.5 0 1 0 12 6.5',
  cash: 'M3 7 H21 V17 H3 Z M12 9.5 A2.5 2.5 0 1 0 12 14.5 A2.5 2.5 0 1 0 12 9.5 M6 10 V14 M18 10 V14',
  clock: 'M12 3 A9 9 0 1 0 12 21 A9 9 0 1 0 12 3 M12 7 V12 L15 14',
  briefcase: 'M3 7 H21 V20 H3 Z M8 7 V4 H16 V7 M3 12 H21',
  clipboard: 'M8 4 H5 V21 H19 V4 H16 M9 3 H15 V7 H9 Z M8 11 H16 M8 15 H16',
  filter: 'M4 6 H20 M7 12 H17 M10 18 H14',
  alert: 'M12 3 L22 20 H2 Z M12 9 V14 M12 17 V17.5',
  plus: 'M12 5 V19 M5 12 H19',
  chat: 'M4 5 H20 V16 H9 L5 20 V16 H4 Z',
  external: 'M14 4 H20 V10 M20 4 L11 13 M18 14 V20 H4 V6 H10',
} as const;

export type GlyphName = keyof typeof PATHS;

export function Glyph({ name, size = 20, color, filled = false }: {
  name: GlyphName; size?: number; color: string; filled?: boolean;
}) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
    <Path d={PATHS[name]} fill={filled ? color : 'none'} stroke={color} strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}
