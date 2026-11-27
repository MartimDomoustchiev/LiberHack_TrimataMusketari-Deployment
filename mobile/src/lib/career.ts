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
  tech: { bg: 'Програмист', en: 'Developer', palette: { sky: '#e3e5ff', ground: '#d6dcf3', accent: '#6d55f0' } },
  design: { bg: 'Дизайнер', en: 'Designer', palette: { sky: '#f1e6ff', ground: '#eadbee', accent: '#6d55f0' } },
  architecture: { bg: 'Архитект', en: 'Architect', palette: { sky: '#e2ecf4', ground: '#e9dfd4', accent: '#b84e00' } },
  health: { bg: 'Медицински специалист', en: 'Health professional', palette: { sky: '#e3f2f1', ground: '#d7e9df', accent: '#6d55f0' } },
  culinary: { bg: 'Готвач', en: 'Chef', palette: { sky: '#fff0df', ground: '#eadbce', accent: '#ec7000' } },
  business: { bg: 'Бизнес специалист', en: 'Business professional', palette: { sky: '#eae8fa', ground: '#dedcea', accent: '#6d55f0' } },
  science: { bg: 'Изследовател', en: 'Researcher', palette: { sky: '#e2eef3', ground: '#dbe7e6', accent: '#6d55f0' } },
  education: { bg: 'Преподавател', en: 'Educator', palette: { sky: '#fff1df', ground: '#e9e1d1', accent: '#b84e00' } },
  law: { bg: 'Юрист', en: 'Legal professional', palette: { sky: '#e9e8f2', ground: '#ddd9e5', accent: '#6d55f0' } },
  media: { bg: 'Журналист', en: 'Journalist', palette: { sky: '#f5eaf0', ground: '#e8dce4', accent: '#b84e00' } },
  general: { bg: 'Изследовател на възможности', en: 'Explorer', palette: { sky: '#f3eafa', ground: '#e9e3ed', accent: '#ec7000' } },
};
