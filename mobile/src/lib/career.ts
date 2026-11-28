export type Theme = 'tech' | 'design' | 'architecture' | 'health' | 'culinary' | 'business' | 'science' | 'education' | 'law' | 'media' | 'general';
const themes: [Theme, RegExp][] = [
  ['architecture', /архитект|architect|строител|civil engineer/i],
  ['tech', /програм|разработ|софтуер|инженер|данни|анализатор|изкуствен интелект|кибер|тестер|developer|program|software|engineer|data|analyst|\bai\b|machine learning|cyber|\bqa\b/i],
  ['health', /медицин|лекар|сестра|doctor|nurs|medical|health/i],
  ['culinary', /готвач|кулинар|chef|cook/i],
  ['education', /учител|преподав|teacher|education/i],
  ['law', /адвокат|юрист|право|lawyer|legal/i],
  ['media', /журналист|меди|journalis|media/i],
  ['business', /менидж|бизнес|маркетинг|management|manager|business|marketing/i],
  ['science', /биолог|наук|химик|физик|scient|biolog|chemist/i],
  ['design', /дизайн|designer|design/i],
];
export function careerTheme(dream: string): Theme {
  return themes.find(([, pattern]) => pattern.test(dream))?.[0] ?? 'general';
}
export const careerThemes: Record<Theme, { bg: string; en: string; palette: { sky: string; ground: string; accent: string } }> = {
  tech: { bg: 'Програмист', en: 'Developer', palette: { sky: '#e4ebf9', ground: '#d6e1f6', accent: '#0c45b0' } },
  design: { bg: 'Дизайнер', en: 'Designer', palette: { sky: '#edf1fa', ground: '#e6d5c8', accent: '#0c45b0' } },
  architecture: { bg: 'Архитект', en: 'Architect', palette: { sky: '#e4ebf9', ground: '#e8d4bf', accent: '#7a3e26' } },
  health: { bg: 'Медицински специалист', en: 'Health professional', palette: { sky: '#ecf2f9', ground: '#e1e9f5', accent: '#0c45b0' } },
  culinary: { bg: 'Готвач', en: 'Chef', palette: { sky: '#f6ece1', ground: '#e6cdb5', accent: '#7a3e26' } },
  business: { bg: 'Бизнес специалист', en: 'Business professional', palette: { sky: '#e4ebf9', ground: '#d9e3f6', accent: '#0c45b0' } },
  science: { bg: 'Изследовател', en: 'Researcher', palette: { sky: '#eaf0f8', ground: '#dce6f5', accent: '#0c45b0' } },
  education: { bg: 'Преподавател', en: 'Educator', palette: { sky: '#f5e8d9', ground: '#e8d8c5', accent: '#7a3e26' } },
  law: { bg: 'Юрист', en: 'Legal professional', palette: { sky: '#e8edf6', ground: '#e4d6c7', accent: '#0c45b0' } },
  media: { bg: 'Журналист', en: 'Journalist', palette: { sky: '#f3e5d8', ground: '#e9d2bf', accent: '#7a3e26' } },
  general: { bg: 'Изследовател на възможности', en: 'Explorer', palette: { sky: '#f6ece1', ground: '#e8d4bf', accent: '#7a3e26' } },
};
