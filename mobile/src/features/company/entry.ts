import { strings } from './strings';

/** The Profile hub's row for companies (every person can have companies). */
export const entries = [{
  route: '/companies',
  icon: 'business-outline',
  label: { bg: strings.bg.title, en: strings.en.title },
}] as const;
