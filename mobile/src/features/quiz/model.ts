import {
  HEART_REFILL_MS, LESSONS_PER_STEP, MAX_HEARTS, currentHearts, msUntilNextHeart, parseQuestions, type QuizQuestion,
} from './rules';

// Rows the app reads with the user's own session (row-level security: own rows only).
export type QuizLessonRow = { id: string; step_id: string; lesson_no: number };
export type QuizAttemptRow = { lesson_id: string; correct: number; total: number; xp: number; created_at: string };
export type QuizHeartsRow = { hearts: number; updated_at: string };
/** Everything the Map, the status pill and the Quests need. `null` in AppData = the quiz isn't set up yet. */
export type QuizData = { lessons: QuizLessonRow[]; attempts: QuizAttemptRow[]; hearts: QuizHeartsRow | null };

export type LessonState = 'locked' | 'open' | 'done' | 'perfect';
type StepLike = { id: string; position: number; done: boolean };
type LessonProgress = { finished: boolean; perfect: boolean };

/** PostgREST's answer for a table that doesn't exist yet (the quiz migration hasn't run). */
export function isMissingTable(error: { code?: string } | null | undefined): boolean {
  return error?.code === 'PGRST205' || error?.code === '42P01';
}

/** Hearts right now; full when the quiz isn't set up yet or the user never lost one. */
export function heartsNow(quiz: QuizData | null | undefined, now = new Date()): number {
  return currentHearts(quiz?.hearts?.hearts, quiz?.hearts?.updated_at, now);
}

/** Whole minutes until the next heart (at least 1), or 0 when hearts are full. */
export function minutesUntilNextHeart(quiz: QuizData | null | undefined, now = new Date()): number {
  const row = quiz?.hearts;
  if (!row) return 0;
  const ms = msUntilNextHeart(row.hearts, row.updated_at, now);
  return ms > 0 ? Math.max(1, Math.ceil(ms / 60000)) : 0;
}

/** The bridge currently returns a localized message, with the wait rounded up to whole minutes. */
export function refusedHeartRow(
  message: string, noHearts: (n: number) => string, stored?: QuizHeartsRow | null, now = new Date(),
) {
  const minutes = Number(/(\d+) (?:min|мин)\.$/.exec(message)?.[1]);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > HEART_REFILL_MS / 60_000) return null;
  if (message !== noHearts(minutes)) return null;
  if (stored && currentHearts(stored.hearts, stored.updated_at, now) === 0 &&
    Math.ceil(msUntilNextHeart(stored.hearts, stored.updated_at, now) / 60_000) === minutes) return stored;
  const updatedAt = now.getTime() + minutes * 60_000 - HEART_REFILL_MS;
  return { hearts: 0, updated_at: new Date(updatedAt).toISOString() };
}

/**
 * Position of the current step: the first one not done. Like startLesson on the server, lessons of
 * steps after it are locked; when every step is done, all are open.
 */
export function currentPosition(steps: StepLike[]): number {
  const sorted = [...steps].sort((a, b) => a.position - b.position);
  return sorted.find(step => !step.done)?.position ?? Number.POSITIVE_INFINITY;
}

function progressKey(stepId: string, lessonNo: number) {
  return `${stepId}:${lessonNo}`;
}

/**
 * Finished / perfect per step lesson. A lesson exists once per language; like the server's check,
 * an attempt in either language counts.
 */
export function lessonProgress(quiz: QuizData): Map<string, LessonProgress> {
  const lessons = new Map(quiz.lessons.map(lesson => [lesson.id, lesson]));
  const progress = new Map<string, LessonProgress>();
  for (const attempt of quiz.attempts) {
    const lesson = lessons.get(attempt.lesson_id);
    if (!lesson) continue;
    const key = progressKey(lesson.step_id, lesson.lesson_no);
    const previous = progress.get(key) ?? { finished: false, perfect: false };
    const perfect = attempt.total > 0 && attempt.correct === attempt.total;
    progress.set(key, { finished: true, perfect: previous.perfect || perfect });
  }
  return progress;
}

/**
 * The three lessons of a step, by the rules startLesson enforces: a step after the current one is
 * locked; lesson N opens once lesson N-1 has an attempt. Finished lessons show done, or perfect.
 */
export function stepLessons(
  step: StepLike, steps: StepLike[], quiz: QuizData, progress = lessonProgress(quiz),
): LessonState[] {
  const stepLocked = step.position > currentPosition(steps);
  const states: LessonState[] = [];
  for (let lessonNo = 1; lessonNo <= LESSONS_PER_STEP; lessonNo++) {
    const own = progress.get(progressKey(step.id, lessonNo));
    const previous = progress.get(progressKey(step.id, lessonNo - 1));
    const previousFinished = lessonNo === 1 || previous?.finished;
    if (stepLocked || !previousFinished) states.push('locked');
    else if (own?.perfect) states.push('perfect');
    else if (own?.finished) states.push('done');
    else states.push('open');
  }
  return states;
}

/** How many of a step's lessons have been finished ("2/3" under a map node). */
export function finishedCount(states: LessonState[]): number {
  return states.filter(state => state === 'done' || state === 'perfect').length;
}

/** A fill-in prompt split around its blank ("___" or a longer run of underscores). */
export function splitBlank(prompt: string): [string, string] | null {
  const match = /_{3,}/.exec(prompt);
  if (!match) return null;
  return [prompt.slice(0, match.index), prompt.slice(match.index + match[0].length)];
}

/** Questions as the app shows them: a known kind, a fill-in only when its prompt has a blank. */
export function playableQuestions(value: unknown): QuizQuestion[] {
  return parseQuestions(value).filter(question =>
    question.prompt.trim() && question.options.every(option => typeof option === 'string' && option.trim()) &&
    (question.kind === 'truefalse' ? question.options.length === 2 :
      question.options.length >= 3 && question.options.length <= 4)
  ).map(question => {
    const kind = question.kind === 'truefalse' || question.kind === 'fill' ? question.kind : 'choice';
    return {
      kind: kind === 'fill' && !splitBlank(question.prompt) ? 'choice' : kind,
      prompt: question.prompt,
      options: question.options,
      answer: question.answer,
      explain: typeof question.explain === 'string' ? question.explain : '',
    };
  });
}

/** What finishLesson receives: one option index per question, -1 for questions never answered. */
export function finalAnswers(chosen: number[], total: number): number[] {
  return Array.from({ length: total }, (_, index) => {
    const answer = chosen[index];
    return Number.isInteger(answer) && answer >= 0 ? answer : -1;
  });
}

export type StartedLesson = { lessonId: string; questions: QuizQuestion[]; hearts: number };
export type LessonResult = { correct: number; total: number; xp: number; perfect: boolean; hearts: number };

function count(value: unknown, max = Number.POSITIVE_INFINITY): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max ? value : null;
}

/** startLesson's `data` → a playable lesson, or null when it's unusable. */
export function readStartedLesson(
  data: Record<string, unknown> | undefined, expectedLessonNo?: number,
): StartedLesson | null {
  if (expectedLessonNo !== undefined && data?.lessonNo !== expectedLessonNo) return null;
  const lessonId = typeof data?.lessonId === 'string' ? data.lessonId : '';
  const questions = playableQuestions(data?.questions);
  const hearts = count(data?.hearts, MAX_HEARTS);
  if (!lessonId || !Array.isArray(data?.questions) || questions.length !== data.questions.length ||
    questions.length === 0 || hearts === null || hearts === 0) return null;
  return { lessonId, questions, hearts };
}

/** finishLesson's `data` → the server's score, or null when it's unusable. */
export function readLessonResult(
  data: Record<string, unknown> | undefined, expectedTotal?: number,
): LessonResult | null {
  if (expectedTotal !== undefined && data?.total !== expectedTotal) return null;
  const correct = count(data?.correct);
  const total = count(data?.total);
  const xp = count(data?.xp);
  const hearts = count(data?.hearts, MAX_HEARTS);
  if (correct === null || total === null || xp === null || hearts === null || total === 0) return null;
  if (correct > total || data?.perfect !== (correct === total)) return null;
  return { correct, total, xp, hearts, perfect: correct === total };
}
