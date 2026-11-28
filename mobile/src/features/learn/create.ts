export const MAX_DREAM_LENGTH = 120;
const MIN_DREAM_LENGTH = 3;

function normalizeDream(text: string) {
  return text.trim().replace(/\s+/g, ' ');
}

export function cleanDream(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const dream = normalizeDream(text);
  return dream.length >= MIN_DREAM_LENGTH && dream.length <= MAX_DREAM_LENGTH ? dream : null;
}

export function dreamCharactersNeeded(text: string): number {
  return Math.max(0, MIN_DREAM_LENGTH - normalizeDream(text).length);
}
