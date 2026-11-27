import { describe, expect, it } from 'vitest';
import {
  cvFields, existingBullets, hasAnswer, moveBullet, questionKeys, removeBullet, updateBullet,
} from '../src/features/cv/model';
import { strings } from '../src/features/cv/strings';
import { entries } from '../src/features/cv/entry';

const bullets = [
  { achievement_id: 'a', text: 'First' },
  { achievement_id: 'b', text: 'Second' },
  { achievement_id: 'c', text: 'Third' },
];

describe('cv bullets', () => {
  it('moves a line up and down', () => {
    expect(moveBullet(bullets, 1, -1).map(b => b.achievement_id)).toEqual(['b', 'a', 'c']);
    expect(moveBullet(bullets, 1, 1).map(b => b.achievement_id)).toEqual(['a', 'c', 'b']);
  });

  it('leaves the list alone at the edges and does not mutate it', () => {
    expect(moveBullet(bullets, 0, -1)).toBe(bullets);
    expect(moveBullet(bullets, 2, 1)).toBe(bullets);
    expect(moveBullet(bullets, 5, -1)).toBe(bullets);
    moveBullet(bullets, 0, 1);
    expect(bullets.map(b => b.achievement_id)).toEqual(['a', 'b', 'c']);
  });

  it('edits and removes a line by achievement id', () => {
    expect(updateBullet(bullets, 'b', 'Changed')[1]).toEqual({ achievement_id: 'b', text: 'Changed' });
    expect(removeBullet(bullets, 'b').map(b => b.achievement_id)).toEqual(['a', 'c']);
  });

  it('drops lines whose achievement no longer exists, as the website does', () => {
    const kept = existingBullets(bullets, [{ id: 'c', title: 'C' }, { id: 'a', title: 'A' }]);
    expect(kept.map(b => b.achievement_id)).toEqual(['a', 'c']);
  });
});

describe('saveCv form fields', () => {
  it('sends summary, one bullet_id + bullet_text pair per line in CV order, then skills', () => {
    const fields = cvFields({ summary: 'Hello there', bullets: removeBullet(moveBullet(bullets, 2, -1), 'a'),
      skills: 'Figma, Canva' });
    expect(fields).toEqual([
      ['summary', 'Hello there'],
      ['bullet_id', 'c'], ['bullet_text', 'Third'],
      ['bullet_id', 'b'], ['bullet_text', 'Second'],
      ['skills', 'Figma, Canva'],
    ]);
  });

  it('still sends summary and skills when every line was removed', () => {
    expect(cvFields({ summary: 'Only a summary', bullets: [], skills: '' }))
      .toEqual([['summary', 'Only a summary'], ['skills', '']]);
  });
});

describe('guided answers', () => {
  it('uses the website field names', () => {
    expect([...questionKeys]).toEqual(['school', 'help', 'proud']);
  });

  it('needs one answer of three or more characters, like guidedAnswersAction', () => {
    expect(hasAnswer({ school: '', help: '  ab  ', proud: '' })).toBe(false);
    expect(hasAnswer({ school: '', help: '', proud: 'abc' })).toBe(true);
  });
});

describe('cv strings and entry', () => {
  it('has the same keys in Bulgarian and English', () => {
    expect(Object.keys(strings.bg).sort()).toEqual(Object.keys(strings.en).sort());
    expect(Object.keys(strings.bg.prompts).sort()).toEqual([...questionKeys].sort());
  });

  it('formats the step counter in both languages', () => {
    expect(strings.bg.question(2, 3)).toBe('Въпрос 2 от 3');
    expect(strings.en.question(2, 3)).toBe('Question 2 of 3');
  });

  it('exposes My CV for the profile hub', () => {
    expect(entries).toEqual([{ route: '/cv', icon: 'document-text-outline', label: { bg: 'Моето CV', en: 'My CV' } }]);
  });
});
