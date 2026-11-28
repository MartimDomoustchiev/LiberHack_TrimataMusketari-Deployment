import { strings } from './strings';

/** The Profile hub shows this row only to a person who added a company (Settings). */
export const entries = [{
  route: '/company',
  icon: 'business-outline',
  label: { bg: strings.bg.title, en: strings.en.title },
}] as const;
