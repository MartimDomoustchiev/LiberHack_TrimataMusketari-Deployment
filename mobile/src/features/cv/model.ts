/** Mirrors the website's `cvs` row (src/lib/types.ts: Cv, CvBullet). */
export type Bullet = { achievement_id: string; text: string };
export type Cv = { summary: string; bullets: Bullet[]; skills: string[] };
export type Source = { id: string; title: string };
export type CvDraft = { summary: string; bullets: Bullet[]; skills: string };

/** The website's guided question names (src/app/cv/page.tsx: GUIDED_NAMES). */
export const questionKeys = ['school', 'help', 'proud'] as const;
export type QuestionKey = (typeof questionKeys)[number];
export type Answers = Record<QuestionKey, string>;

/** The limits of the website's CV form and server actions. */
export const limits = { summary: 600, bullet: 220, skills: 600, answer: 200, minAnswer: 3 };

/** guidedAnswersAction keeps only answers of three or more characters. */
export function hasAnswer(answers: Answers) {
  return questionKeys.some(key => answers[key].trim().length >= limits.minAnswer);
}

/** Lines whose achievement was deleted are dropped, as on the website: every line points at something real. */
export function existingBullets(bullets: Bullet[], achievements: Source[]) {
  const ids = new Set(achievements.map(item => item.id));
  return bullets.filter(bullet => ids.has(bullet.achievement_id));
}

export function moveBullet(bullets: Bullet[], index: number, direction: -1 | 1) {
  const target = index + direction;
  if (index < 0 || index >= bullets.length || target < 0 || target >= bullets.length) return bullets;
  const moved = [...bullets];
  [moved[index], moved[target]] = [moved[target], moved[index]];
  return moved;
}

export function updateBullet(bullets: Bullet[], id: string, text: string) {
  return bullets.map(item => (item.achievement_id === id ? { ...item, text } : item));
}

export function removeBullet(bullets: Bullet[], id: string) {
  return bullets.filter(item => item.achievement_id !== id);
}

/**
 * The fields the website's CV form posts to saveCvAction, in form order: summary, one
 * bullet_id + bullet_text pair per line (the action reads them with getAll, so order = CV order), skills.
 */
export function cvFields(draft: CvDraft): [string, string][] {
  const fields: [string, string][] = [['summary', draft.summary]];
  for (const bullet of draft.bullets) {
    fields.push(['bullet_id', bullet.achievement_id]);
    fields.push(['bullet_text', bullet.text]);
  }
  fields.push(['skills', draft.skills]);
  return fields;
}
