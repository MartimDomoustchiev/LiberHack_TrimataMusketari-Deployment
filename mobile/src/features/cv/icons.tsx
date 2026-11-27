import Svg, { Path } from 'react-native-svg';
import { theme } from '@/theme';

/** Line icons for the CV screens, drawn like the shared set in src/components/icons.tsx. */
const paths = {
  document: 'M6 2 H14 L20 8 V22 H6 Z M14 2 V8 H20 M9 13 H17 M9 17 H15',
  sparkles: 'M11 3 L12.8 8.2 L18 10 L12.8 11.8 L11 17 L9.2 11.8 L4 10 L9.2 8.2 Z '
    + 'M18.5 14.5 L19.3 16.7 L21.5 17.5 L19.3 18.3 L18.5 20.5 L17.7 18.3 L15.5 17.5 L17.7 16.7 Z',
  question: 'M12 2 A10 10 0 1 0 12 22 A10 10 0 1 0 12 2 M9.5 9.5 A2.5 2.5 0 1 1 13 11.8 '
    + 'C12.4 12.2 12 12.7 12 13.5 V14 M12 17.4 V17.6',
  alert: 'M12 2 A10 10 0 1 0 12 22 A10 10 0 1 0 12 2 M12 7 V13 M12 16.4 V16.6',
  check: 'M7 12 L10 15 L17 8 M12 2 A10 10 0 1 0 12 22 A10 10 0 1 0 12 2',
  pencil: 'M4 20 L4.6 16 L16 4.6 L19.4 8 L8 19.4 Z M13.6 7 L17 10.4',
  print: 'M7 9 V3 H17 V9 M7 17 H4 V9 H20 V17 H17 M7 14 H17 V21 H7 Z',
  trash: 'M4 7 H20 M10 3 H14 M6 7 L7 21 H17 L18 7 M10 11 V17 M14 11 V17',
  up: 'M12 20 V4 M5 11 L12 4 L19 11',
  down: 'M12 4 V20 M5 13 L12 20 L19 13',
  book: 'M3 5 C7 3 10 4 12 6 C14 4 17 3 21 5 V19 C17 17 14 18 12 20 C10 18 7 17 3 19 Z M12 6 V20',
} as const;

export type CvIconName = keyof typeof paths;

export function CvIcon({ name, size = 20, color = theme.brand }: { name: CvIconName; size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      <Path d={paths[name]} fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
