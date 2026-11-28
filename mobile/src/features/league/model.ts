import type { Language } from '@/lib/i18n';

export type LeagueStanding = { place: number; first_name: string; initials: string; xp: number; is_me: boolean };

export function leagueName(row: LeagueStanding, language: Language) {
  if (row.is_me) return language === 'bg' ? 'Ти' : 'You';
  return [row.first_name, row.initials && `${row.initials}.`].filter(Boolean).join(' ')
    || (language === 'bg' ? 'Участник' : 'Member');
}

/** The RPC orders standings by place and includes the viewer even when they are outside the leaders. */
export function leaguePreview(rows: readonly LeagueStanding[]) {
  return {
    leaders: rows.filter(row => row.place <= 3),
    place: rows.find(row => row.is_me)?.place,
  };
}
