/**
 * The chapter interview as the phone app shows it: what the bridge answers (startInterview, answerInterview and
 * finishInterview, see src/app/actions/interview.ts) and the small rules of the chat. The server decides everything
 * (eligibility, cooldown, scoring); this file only reads its answers and tells the screen what may be done next.
 * No React Native or `@/` imports (the tests load this file).
 */

/** Copies of INTERVIEW_ANSWER_LIMIT, INTERVIEW_MIN_QUESTIONS and INTERVIEW_MAX_QUESTIONS in src/lib/coach/interview.ts. */
export const ANSWER_LIMIT = 1500;
export const MIN_QUESTIONS = 8;
export const MAX_QUESTIONS = 12;

export type InterviewTurn = { role: 'interviewer' | 'candidate'; content: string };
export type InterviewSession = { id: string; transcript: InterviewTurn[]; questionCount: number };
export type InterviewScore = { skill: string; score: number };
export type InterviewImprovement = { lessonId: string; action: string };
/** A finished interview. `retryHours` is 0 when there is nothing to wait for (always, once passed). */
export type SavedInterview = {
  passed: boolean; scores: InterviewScore[]; improvements: InterviewImprovement[]; retryHours: number;
};
/** What the server answers to the three actions: the open chat, or the saved result of a finished interview. */
export type InterviewReply =
  | { kind: 'session'; session: InterviewSession }
  | { kind: 'saved'; saved: SavedInterview };

// ---------------------------------------------------------------- what the bridge answers

type Data = Record<string, unknown> | undefined;

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}
function count(value: unknown, max = Number.POSITIVE_INFINITY): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max ? value : null;
}
const sameId = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** All or nothing: leaving out a turn would show a chat that never happened. */
function readTurns(value: unknown): InterviewTurn[] | null {
  if (!Array.isArray(value)) return null;
  const turns: InterviewTurn[] = [];
  for (const raw of value) {
    if (!record(raw) || (raw.role !== 'interviewer' && raw.role !== 'candidate')) return null;
    const content = text(raw.content);
    if (!content) return null;
    turns.push({ role: raw.role, content });
  }
  return turns;
}

function readSession(value: unknown): InterviewSession | null {
  if (!record(value)) return null;
  const id = text(value.id);
  const transcript = readTurns(value.transcript);
  const questionCount = count(value.questionCount, MAX_QUESTIONS);
  // an open interview always has asked its first question
  if (!id || !transcript || transcript.length === 0 || questionCount === null || questionCount < 1) return null;
  return { id, transcript, questionCount };
}

/** All or nothing, like the turns: the verdict is explained by exactly these scores. */
function readSaved(value: unknown): SavedInterview | null {
  if (!record(value) || !record(value.result)) return null;
  const { verdict, scores: rawScores, improvements: rawImprovements } = value.result;
  if ((verdict !== 'passed' && verdict !== 'not_yet') || !Array.isArray(rawScores) || !Array.isArray(rawImprovements)) return null;

  const scores: InterviewScore[] = [];
  for (const raw of rawScores) {
    if (!record(raw)) return null;
    const skill = text(raw.skill);
    const { score } = raw;
    if (!skill || typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 100) return null;
    scores.push({ skill, score });
  }
  const improvements: InterviewImprovement[] = [];
  for (const raw of rawImprovements) {
    if (!record(raw)) return null;
    const lessonId = text(raw.lessonId);
    const action = text(raw.action);
    if (!lessonId || !action) return null;
    improvements.push({ lessonId, action });
  }
  const retryHours = count(value.retryHours);
  if (retryHours === null) return null;
  const passed = verdict === 'passed';
  return { passed, scores, improvements, retryHours: passed ? 0 : retryHours };
}

/**
 * The `data` of any of the three actions → the open chat or the saved result, or null when it is unusable.
 * `expectedSessionId`: an answer to a send or a finish is about that session only; a stale answer for another one is never shown.
 */
export function readInterviewReply(data: Data, expectedSessionId?: string): InterviewReply | null {
  if (data?.ok !== true) return null;
  if (data.saved !== undefined) {
    const saved = readSaved(data.saved);
    return saved ? { kind: 'saved', saved } : null;
  }
  const session = readSession(data.session);
  if (!session || (expectedSessionId !== undefined && !sameId(session.id, expectedSessionId))) return null;
  return { kind: 'session', session };
}

// ---------------------------------------------------------------- the rules of the chat

function lastRole(session: InterviewSession): InterviewTurn['role'] | undefined {
  return session.transcript[session.transcript.length - 1]?.role;
}

/** The server takes an answer only while the last turn is the interviewer's question. */
export function isAwaitingAnswer(session: InterviewSession): boolean {
  return lastRole(session) === 'interviewer';
}

/**
 * The server scores only after the minimum number of questions and when the last turn is an answer. The interviewer
 * itself decides when to stop (from the 9th question on), or the maximum is reached, so a question is never open then.
 */
export function canFinish(session: InterviewSession): boolean {
  return session.questionCount >= MIN_QUESTIONS && lastRole(session) === 'candidate';
}

/**
 * Typing is capped at the limit (the field also has maxLength, which cuts a paste natively, and the web build can still get
 * past it). The server counts UTF-16 units, like `length`, so a cut through an emoji would leave half of one, which the
 * database refuses: a high half at the very end is dropped.
 */
export function limitAnswer(value: string): string {
  const cut = value.length > ANSWER_LIMIT ? value.slice(0, ANSWER_LIMIT) : value;
  if (cut.length < ANSWER_LIMIT) return cut;
  const last = cut.charCodeAt(cut.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut;
}

/** Whitespace alone is no answer; the text is sent as typed, so spaces count towards the limit like on the server. */
export function canSend(draft: string, waiting: boolean): boolean {
  return !waiting && draft.trim().length > 0 && draft.length <= ANSWER_LIMIT;
}

/** How full the progress bar is: answers given out of the maximum, and full once the interview is complete. */
export function interviewProgress(session: InterviewSession): number {
  if (canFinish(session)) return 1;
  const answered = session.transcript.filter(turn => turn.role === 'candidate').length;
  return Math.min(answered / MAX_QUESTIONS, 1);
}

/** The bar behind one skill's score. */
export function scoreFraction(score: number): number {
  return Number.isFinite(score) ? Math.max(0, Math.min(score, 100)) / 100 : 0;
}

/** A score is shown as a whole number out of 100. */
export function scoreText(score: number): string {
  return String(Math.round(Math.max(0, Math.min(score, 100))));
}

/**
 * After a failed send or finish the server may still have saved it (a timeout) or the chat may have moved on elsewhere.
 * Then the typed draft belonged to an earlier question and must not be offered again.
 */
export function sessionMovedOn(before: InterviewSession, after: InterviewSession): boolean {
  return !sameId(before.id, after.id) || before.questionCount !== after.questionCount
    || before.transcript.length !== after.transcript.length;
}

export type Recovery = { reply: InterviewReply | null; clearDraft: boolean; error: string | null };

/**
 * What the screen does after a failed send or finish, given what the server says now (`now` is null when it could not be
 * asked either). The failure may still have been saved (a timeout), or the chat may have moved on elsewhere. Then the typed
 * draft belonged to an earlier question and is dropped, and the message says so. Otherwise the draft stays and the
 * failure's own message is shown. A finished interview opens its result, with no error.
 */
export function recoverAfterFailure(
  before: InterviewSession, now: InterviewReply | null, message: string, movedOnMessage: string,
): Recovery {
  if (!now) return { reply: null, clearDraft: false, error: message };
  if (now.kind === 'saved') return { reply: now, clearDraft: false, error: null };
  if (sessionMovedOn(before, now.session)) return { reply: now, clearDraft: true, error: movedOnMessage };
  return { reply: now, clearDraft: false, error: message };
}

/**
 * "Try again" only helps when the failure is temporary: the AI was busy or something unexpected failed ('ai_error',
 * 'failed', the bridge's 'ai_busy' and 'not_ready'), or the session moved on ('changed'), or the request never got an
 * answer (no reason: a lost connection). A chapter that is locked, not yours, in cooldown or already passed, a used-up
 * limit, missing material or a feature that is off or not set up will answer the same again, so the screen offers
 * Back only. A reason this list does not know hides the button too: a missing button costs a tap, a useless one
 * costs trust. The website's reasons are checked against this list by tests/mobile-interview-parity.test.ts.
 */
const RETRYABLE_REASONS: readonly string[] = ['ai_error', 'failed', 'changed', 'ai_busy', 'not_ready'];
export function canRetryStart(reason: string | undefined): boolean {
  return reason === undefined || RETRYABLE_REASONS.includes(reason);
}

/** The lesson an improvement points to. The id comes from the server, so it is encoded like any value put in a path. */
export function lessonHref(lessonId: string): string {
  return `/learn/${encodeURIComponent(lessonId)}`;
}

/** The result only names lessons by id; the learning path on the phone knows their titles. */
export function lessonTitle(lessons: readonly { id: string; title: string }[] | undefined, lessonId: string): string | null {
  return lessons?.find(lesson => sameId(lesson.id, lessonId))?.title ?? null;
}
