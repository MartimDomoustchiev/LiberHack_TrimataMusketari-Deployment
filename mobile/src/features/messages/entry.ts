import { strings } from './strings';

/** Messages are only about jobs: the Profile hub lists them (and the Internships tab has a button). */
export const entries = [{
  route: '/messages',
  icon: 'chatbubbles-outline',
  label: { bg: strings.bg.title, en: strings.en.title },
}] as const;
