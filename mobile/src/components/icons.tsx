import Svg, { Circle, Path } from 'react-native-svg';
const paths: Record<string, string> = {
  clock: 'M12 2 A10 10 0 1 0 12 22 A10 10 0 1 0 12 2 M12 6 V12 L16 14',
  flame: 'M12 2 C13 7 19 8 19 15 A7 7 0 0 1 5 15 C5 11 8 8 10 6 C10 9 12 10 13 10 C14 7 12 5 12 2 Z',
  map: 'M3 5 L9 3 L15 5 L21 3 V19 L15 21 L9 19 L3 21 Z M9 3 V19 M15 5 V21',
  clipboard: 'M8 4 H5 V21 H19 V4 H16 M9 3 H15 V7 H9 Z M8 11 H16 M8 15 H16',
  trophy: 'M7 4 H17 V9 C17 14 15 16 12 16 C9 16 7 14 7 9 Z M7 6 H3 C3 11 5 13 8 13 M17 6 H21 C21 11 19 13 16 13 M12 16 V20 M8 21 H16',
  person: 'M12 12 A4 4 0 1 0 12 4 A4 4 0 1 0 12 12 M4 21 C4 16 7 14 12 14 C17 14 20 16 20 21 Z',
  checkmark: 'M4 12 L10 18 L20 6',
  'checkmark-circle': 'M7 12 L10 15 L17 8 M12 2 A10 10 0 1 0 12 22 A10 10 0 1 0 12 2',
  'lock-closed': 'M7 10 V7 A5 5 0 0 1 17 7 V10 M6 10 H18 V21 H6 Z M12 14 V17',
  navigate: 'M3 12 L21 3 L14 21 L11 14 Z',
  book: 'M3 5 C7 3 10 4 12 6 C14 4 17 3 21 5 V19 C17 17 14 18 12 20 C10 18 7 17 3 19 Z M12 6 V20',
  briefcase: 'M3 7 H21 V20 H3 Z M8 7 V4 H16 V7 M3 12 H21',
  flash: 'M13 2 L5 14 H11 L10 22 L19 10 H13 Z',
  'arrow-up': 'M12 20 V4 M5 11 L12 4 L19 11',
  'chevron-back': 'M15 4 L7 12 L15 20',
  'arrow-down': 'M12 4 V20 M5 13 L12 20 L19 13',
  footsteps: 'M8 3 C5 3 4 6 5 9 L7 12 L10 11 L11 7 C11 5 10 3 8 3 M15 12 C12 12 12 15 13 18 L15 21 L18 20 L19 16 C19 14 17 12 15 12',
  flag: 'M5 21 V3 M5 4 H18 L15 8 L18 12 H5',
  ribbon: 'M12 3 A6 6 0 1 0 12 15 A6 6 0 1 0 12 3 M8 14 L7 22 L12 19 L17 22 L16 14',
  star: 'M12 2 L15 9 L22 9 L17 14 L19 22 L12 18 L5 22 L7 14 L2 9 H9 Z',
  people: 'M9 11 A4 4 0 1 0 9 3 A4 4 0 1 0 9 11 M2 21 C2 16 5 14 9 14 C13 14 16 16 16 21 M16 4 C21 4 21 11 17 11 M18 14 C21 15 22 17 22 21',
  'document-text': 'M6 2 H14 L19 7 V22 H6 Z M14 2 V7 H19 M9 12 H16 M9 16 H16 M9 8 H11',
  chatbubbles: 'M3 5 H15 V13 H8 L4 16 V13 H3 Z M17 9 H21 V17 H20 V20 L16 17 H10 V15',
  notifications: 'M6 17 V11 A6 6 0 0 1 18 11 V17 L20 19 H4 Z M10 21 H14',
  settings: 'M12 9 A3 3 0 1 0 12 15 A3 3 0 1 0 12 9 M12 2 V5 M12 19 V22 M2 12 H5 M19 12 H22 M4.9 4.9 L7 7 M17 17 L19.1 19.1 M4.9 19.1 L7 17 M17 7 L19.1 4.9',
  'git-branch': 'M6 3 V15 M6 21 A3 3 0 1 0 6 15 A3 3 0 1 0 6 21 M18 9 A3 3 0 1 0 18 3 A3 3 0 1 0 18 9 M18 9 C18 14 12 13 7 17',
  'chevron-forward': 'M9 5 L16 12 L9 19',
  heart: 'M12 20.6 L10.7 19.4 C5.6 14.8 2.5 12 2.5 8.4 C2.5 5.6 4.7 3.4 7.5 3.4 C9.1 3.4 10.7 4.2 12 5.4 '
    + 'C13.3 4.2 14.9 3.4 16.5 3.4 C19.3 3.4 21.5 5.6 21.5 8.4 C21.5 12 18.4 14.8 13.3 19.4 Z',
  business: 'M4 21 V4 H14 V21 M14 9 H20 V21 M2 21 H22 M7 8 H11 M7 12 H11 M7 16 H11',
  school: 'M2 9 L12 4 L22 9 L12 14 Z M6 11 V16 C6 17.5 9 19 12 19 C15 19 18 17.5 18 16 V11 M22 9 V14',
};
/** Drawn filled; their "-outline" names stay line icons. */
const filled = new Set(['flame', 'heart']);
export function Ionicons({ name, size = 24, color = '#000' }: { name: string; size?: number; color?: string }) {
  // a missing name (e.g. an icon list shorter than the badge list) draws the fallback circle instead of crashing
  const key = (name ?? '').replace('-outline', '');
  return <Svg width={size} height={size} viewBox="0 0 24 24">
    {paths[key] ? <Path d={paths[key]} fill={filled.has(name) ? color : 'none'} stroke={color} strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" /> : <Circle cx="12" cy="12" r="8" fill="none" stroke={color} />}
  </Svg>;
}
