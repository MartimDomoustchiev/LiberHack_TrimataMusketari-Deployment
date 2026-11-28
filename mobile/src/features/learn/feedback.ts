import type { LessonQuestion, LessonSection } from './model';

// Keep the match for older lessons in sync with src/lib/learn/game.ts.
const STOP = new Set(
  ('the and that this with from your have will what when which into than then they them their there about these those ' +
    'does because also only more most some such each other just like over under very much many true false ' +
    'ако или това тази тези като също които който която което може трябва само всеки всяка всичко когато защото ' +
    'където между след преди през отколкото много малко най вярно невярно').split(' '),
);

function stems(text: string): Set<string> {
  return new Set(
    text.toLowerCase().normalize('NFKC').split(/[^\p{L}\p{N}]+/u)
      .filter(word => word.length > 3 && !STOP.has(word))
      .map(word => word.slice(0, 5)),
  );
}

function sharedStems(words: Set<string>, text: string): number {
  let score = 0;
  for (const word of stems(text)) if (words.has(word)) score++;
  return score;
}

function teachingSection(words: Set<string>, sections: readonly LessonSection[]): LessonSection | undefined {
  let best: LessonSection | undefined;
  let bestScore = 0;
  for (const section of sections) {
    const score = sharedStems(words, `${section.heading} ${section.body}`);
    if (score > 0 && score >= bestScore) {
      best = section;
      bestScore = score;
    }
  }
  return best;
}

export function reminderFor(question: LessonQuestion, sections: readonly LessonSection[]): string | null {
  const words = stems(`${question.prompt} ${question.options[question.answer] ?? ''} ${question.explain}`);
  const section = teachingSection(words, sections);
  if (!section) return null;

  const sentences = section.body.split(/(?<=[.!?…])\s+|\n+/).map(sentence => sentence.trim()).filter(Boolean);
  let best = -1;
  let bestScore = 0;
  sentences.forEach((sentence, index) => {
    const score = sharedStems(words, sentence);
    if (score > bestScore) {
      best = index;
      bestScore = score;
    }
  });
  if (best < 0) return null;

  const sentence = sentences[best];
  const next = sentences[best + 1];
  const text = sentence.length < 70 && next ? `${sentence} ${next}` : sentence;
  return text.length > 280 ? `${text.slice(0, 279).trimEnd()}…` : text;
}

export function wrongAnswerFeedback(question: LessonQuestion, selected: number, sections: readonly LessonSection[]) {
  return {
    wrongReason: question.why?.[selected],
    rightReason: question.explain.trim() || question.why?.[question.answer],
    reminder: question.why ? null : reminderFor(question, sections),
  };
}
