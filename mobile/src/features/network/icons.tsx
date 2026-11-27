import Svg, { Path } from 'react-native-svg';

// Line icons for the network screens, drawn on the same 24-point grid and stroke as src/components/icons.tsx.
const paths = {
  search: 'M11 4 A7 7 0 1 0 11 18 A7 7 0 1 0 11 4 M16 16 L21 21',
  bell: 'M6 17 V11 A6 6 0 0 1 18 11 V17 L20 19 H4 Z M10 22 H14',
  chat: 'M4 5 H20 V16 H10 L6 20 V16 H4 Z',
  'person-add': 'M10 11 A4 4 0 1 0 10 3 A4 4 0 1 0 10 11 M3 21 C3 16 6 14 10 14 C12 14 13.5 14.4 14.5 15 '
    + 'M19 14 V20 M16 17 H22',
  close: 'M6 6 L18 18 M18 6 L6 18',
  location: 'M12 21 C12 21 5 14.5 5 9.5 A7 7 0 0 1 19 9.5 C19 14.5 12 21 12 21 Z '
    + 'M12 7.5 A2 2 0 1 0 12 11.5 A2 2 0 1 0 12 7.5',
  flag: 'M5 21 V3 M5 4 H18 L15 8 L18 12 H5',
  check: 'M5 12 L10 17 L19 7',
  time: 'M12 3 A9 9 0 1 0 12 21 A9 9 0 1 0 12 3 M12 7 V12 L15.5 14',
  sparkles: 'M12 3 L13.6 9.4 L20 11 L13.6 12.6 L12 19 L10.4 12.6 L4 11 L10.4 9.4 Z',
  shield: 'M12 3 L19 6 V11 C19 15.5 16 19 12 21 C8 19 5 15.5 5 11 V6 Z M9 12 L11 14 L15 10',
  verified: 'M7.5 12 L10.5 15 L16.5 9 M12 2.5 A9.5 9.5 0 1 0 12 21.5 A9.5 9.5 0 1 0 12 2.5',
  eye: 'M2 12 C5 6 19 6 22 12 C19 18 5 18 2 12 Z M12 9 A3 3 0 1 0 12 15 A3 3 0 1 0 12 9',
  award: 'M12 3 A6 6 0 1 0 12 15 A6 6 0 1 0 12 3 M8 14 L7 22 L12 19 L17 22 L16 14',
  quote: 'M5 7 H10 V12 C10 15 8.5 17 6 17.5 M14 7 H19 V12 C19 15 17.5 17 15 17.5',
  target: 'M12 3 A9 9 0 1 0 12 21 A9 9 0 1 0 12 3 M12 7.5 A4.5 4.5 0 1 0 12 16.5 A4.5 4.5 0 1 0 12 7.5 '
    + 'M12 11 A1 1 0 1 0 12 13 A1 1 0 1 0 12 11',
  briefcase: 'M3 7 H21 V20 H3 Z M8 7 V4 H16 V7 M3 12 H21',
  external: 'M14 4 H20 V10 M20 4 L11 13 M18 14 V20 H4 V6 H10',
  clipboard: 'M8 4 H5 V21 H19 V4 H16 M9 3 H15 V7 H9 Z M8 11 H16 M8 15 H16',
  people: 'M9 11 A4 4 0 1 0 9 3 A4 4 0 1 0 9 11 M2 21 C2 16 5 14 9 14 C13 14 16 16 16 21 '
    + 'M16 4 C21 4 21 11 17 11 M18 14 C21 15 22 17 22 21',
  chevron: 'M9 5 L16 12 L9 19',
  crown: 'M3 8 L7.5 12 L12 5 L16.5 12 L21 8 L19 19 H5 Z',
} as const;

export type NetIconName = keyof typeof paths;

export function NetIcon({ name, size = 18, color }: { name: NetIconName; size?: number; color: string }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants">
    <Path d={paths[name]} fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round"
      strokeLinejoin="round" />
  </Svg>;
}
