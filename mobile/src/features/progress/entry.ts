import { strings } from './strings';

export const entries = [
  { route: '/log', icon: 'book-outline', label: { bg: strings.bg.log, en: strings.en.log } },
  { route: '/path', icon: 'git-branch-outline', label: { bg: strings.bg.path, en: strings.en.path } },
] as const;
