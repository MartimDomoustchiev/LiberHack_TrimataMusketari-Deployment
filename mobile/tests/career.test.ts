import { describe, expect, it } from 'vitest';
import { careerTheme } from '../src/lib/career';
describe('career themes', () => {
  it.each([['Анализатор на данни','tech'], ['Data scientist','tech'], ['AI инженер','tech'], ['Строителен инженер','architecture'], ['Програмист','tech'], ['програмист','tech'], ['Уеб програмист','tech'], ['Full-stack developer','tech'], ['Графичен дизайнер','design'], ['Медицинска сестра','health'], ['Мениджър социални мрежи','business'], ['Архитект','architecture'], ['Готвач','culinary'], ['Chef','culinary'], ['Учител по математика','education'], ['Адвокат','law'], ['Журналист','media'], ['Биолог','science'], ['','general'], ['Космонавт','general']])('%s → %s', (dream, expected) => expect(careerTheme(dream)).toBe(expected));
});
