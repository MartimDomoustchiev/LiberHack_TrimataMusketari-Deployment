import { useApp } from '@/lib/app-context';

/**
 * Each feature keeps its own Bulgarian + English text in src/features/<feature>/strings.ts
 * (export const strings = { bg: {...}, en: {...} }) and reads it with useFeatureStrings(strings).
 * Bulgarian uses informal "ти" and gender-neutral wording; plurals via formatDays-style helpers.
 */
export function useFeatureStrings<T>(strings: { bg: T; en: T }): T {
  const { language } = useApp();
  return strings[language];
}
