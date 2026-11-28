import type { StartedLesson } from './model';

export type Turn = { index: number; selected: number | null; answers: number[] };
export const firstTurn: Turn = { index: 0, selected: null, answers: [] };

type Move =
  | { type: 'choose'; index: number; option: number }
  | { type: 'check' | 'continue'; index: number };

/** Events belong to the question that rendered their button. Ignore late or duplicate taps. */
export function advanceTurn(turn: Turn, move: Move): Turn {
  if (turn.index !== move.index) return turn;
  const checked = turn.answers.length > turn.index;
  switch (move.type) {
    case 'choose':
      return checked ? turn : { ...turn, selected: move.option };
    case 'check':
      return checked || turn.selected === null ? turn : { ...turn, answers: [...turn.answers, turn.selected] };
    case 'continue':
      return checked ? { ...turn, index: turn.index + 1, selected: null } : turn;
  }
}

export function remainingHearts(lesson: StartedLesson, answers: number[]) {
  const mistakes = answers.filter((answer, index) => answer !== lesson.questions[index].answer).length;
  return Math.max(0, lesson.hearts - mistakes);
}
