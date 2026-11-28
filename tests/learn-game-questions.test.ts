import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { checkTaskOnce } from "@/components/learn/game/check-task";
import { EndScreen, WhyWrong } from "@/components/learn/game/level";
import { QuestionActions } from "@/components/learn/game/question-actions";
import { QuestionView } from "@/components/learn/game/question-view";
import type {
  ExerciseAnswer, ExerciseQuestion, LessonSection, MatchQuestion, MultiQuestion, OrderQuestion, TypedQuestion,
} from "@/lib/contracts";
import { learnGameBg, learnGameEn as copy } from "@/lib/i18n/learn-game";
import { learnPlayerEn } from "@/lib/i18n/learn-player";
import {
  buildAnswerPayload, canContinueWithoutCheck, checkAnswer, displayOrder, emptyAnswer, gradedTask, initialAnswer, isAnswered, isMatchOptionUsed,
  looksLikeCode, moveOrderItem, numberKeyAnswer, rememberFirstAnswer, setMatchPair, summarizeAnswers, toggleOption,
  type GradedTask, type LevelQuestion, type LevelTask, type TaskChecks,
} from "@/lib/learn/answer-state";
import type { GradeTaskResult, TaskGrade } from "@/lib/learn/api";
import { parseExerciseAnswers, parseTaskSeals, scoreExercise } from "@/lib/learn/exercise";
import { buildLevelPlan, interactiveLevelPlan } from "@/lib/learn/game";
import { QUESTION_LIMITS, TASK_PASS_SCORE } from "@/lib/learn/questions";
import { parseCommand, questionVoiceItem, voiceAnswerIndex } from "@/lib/learn/voice";

vi.mock("@/app/actions/coach", () => ({ reviewAttempt: vi.fn() }));
vi.mock("@/app/actions/learn-exercise", () => ({ finishExercise: vi.fn(), markLessonRead: vi.fn() }));
vi.mock("@/app/actions/learn-progress", () => ({ loadVoicePosition: vi.fn(), saveVoicePosition: vi.fn() }));
vi.mock("@/app/actions/learn-task", () => ({ gradeTask: vi.fn() }));
vi.mock("@/app/actions/review", () => ({ answerReviewQuestion: vi.fn(), startReviewTest: vi.fn() }));

const base = { concept: "one", prompt: "Which step fits?", explain: "Explanation marker" };
const closed: ExerciseQuestion = { ...base, id: "closed", kind: "choice", options: ["A", "B", "C"], answer: 1 };
const truefalse: ExerciseQuestion = { ...base, id: "tf", kind: "truefalse", options: ["False.", "True."], answer: 0 };
const fill: ExerciseQuestion = { ...closed, id: "fill", kind: "fill", prompt: "Use the ___ option.", answer: 2 };
const multi: MultiQuestion = {
  ...base, id: "multi", kind: "multi", options: ["Attributes", "Metadata", "Elements", "Branches", "Header", "Footer"], correct: [0, 2],
};
const order: OrderQuestion = { ...base, id: "order", kind: "order", items: ["Review", "Draft", "Publish"], order: [1, 0, 2] };
const match: MatchQuestion = { ...base, id: "match", kind: "match", left: ["Apple", "Fern", "Oak"], right: ["Tree", "Plant", "Fruit"], pairs: [2, 1, 0] };
const typed: TypedQuestion = { ...base, id: "typed", kind: "typed", accepted: ["git status", "git status -s"], hint: "Check the working tree." };
const task: LevelTask = {
  ...base, id: "task", kind: "task", prompt: "Write a SQL query", rubric: ["Returns names", "Filters customers"], starter: "SELECT name",
};
const future = { ...base, id: "future", kind: "new-kind" } as unknown as LevelQuestion;
const response = " SELECT name FROM customers WHERE active; ";
const modelAnswer = "Example SQL solution";
const grade: TaskGrade = {
  score: TASK_PASS_SCORE, modelAnswer, feedback: "The filter could be clearer.",
  criteria: [{ text: task.rubric[0], met: true }, { text: task.rubric[1], met: false }],
};
const graded: GradedTask = { grade, answer: response, seal: "verified-score-seal" };
const checks: TaskChecks = new Map([[task.id, graded]]);

describe("first answer and exercise payload", () => {
  it.each<[LevelQuestion, ExerciseAnswer, ExerciseAnswer, ExerciseAnswer]>([
    [closed, 1, 2, 1.5], [truefalse, 0, 1, 0.5], [fill, 2, 1, 1.5],
    [multi, [2, 0], [0, 1], [0]], [order, [1, 0, 2], [0, 1, 2], [1, 0]],
    [match, [2, 1, 0], [0, 1, 2], [2, -1, 0]], [typed, "  ‘ＧＩＴ  STATUS’! ", "git log", "git"],
  ])("checks complete, partial and empty answers for $kind", (question, right, wrong, partial) => {
    expect(isAnswered(question, right)).toBe(true);
    expect(isAnswered(question, wrong)).toBe(true);
    expect(isAnswered(question, emptyAnswer(question))).toBe(false);
    expect(checkAnswer(question, right)).toBe(true);
    expect(checkAnswer(question, wrong)).toBe(false);
    expect(checkAnswer(question, partial)).toBe(false);
    expect(checkAnswer(question, emptyAnswer(question))).toBe(false);
  });

  it("requires unique complete index lists for order and match, and a nonempty set for multi", () => {
    expect(isAnswered(multi, [0])).toBe(true);
    expect(isAnswered(multi, [0, 0])).toBe(false);
    expect(isAnswered(multi, [6])).toBe(false);
    expect(isAnswered(order, [1, 0])).toBe(false);
    expect(isAnswered(order, [1, 1, 2])).toBe(false);
    expect(isAnswered(match, [2, -1, 0])).toBe(false);
    expect(isAnswered(match, [0, 0, 2])).toBe(false);
    expect(isAnswered(typed, "  ")).toBe(false);
    expect(isAnswered(typed, "a".repeat(QUESTION_LIMITS.typedAnswer + 1))).toBe(false);
  });

  it("does not accept extra options on a choose-all question, so ticking everything cannot score", () => {
    expect(checkAnswer(multi, [0, 2])).toBe(true);
    expect(checkAnswer(multi, [0, 1, 2])).toBe(false);
    expect(checkAnswer(multi, [0, 1, 2, 3, 4, 5])).toBe(false);
  });

  it("uses only a grade bound to the exact task response and includes the pass threshold", () => {
    expect(isAnswered(task, response)).toBe(true);
    expect(isAnswered(task, "")).toBe(false);
    expect(isAnswered(task, " \n ")).toBe(false);
    expect(isAnswered(task, "a".repeat(QUESTION_LIMITS.taskAnswer + 1))).toBe(false);
    expect(checkAnswer(task, response, graded)).toBe(true);
    expect(checkAnswer(task, response, { ...graded, grade: { ...grade, score: TASK_PASS_SCORE - 0.01 } })).toBe(false);
    expect(checkAnswer(task, response.trim(), graded)).toBeUndefined();
    expect(checkAnswer(task, "", graded)).toBeUndefined();
    expect(checkAnswer(task, response)).toBeUndefined();
  });

  it("preserves the legacy array of numbers and keeps the first answer through practice", () => {
    const first = rememberFirstAnswer([1], 1, 0, false);
    expect(rememberFirstAnswer(first, 1, 1, false)).toBe(first);
    expect(rememberFirstAnswer(first, 1, 1, true)).toBe(first);
    expect(rememberFirstAnswer(first, 2, 2, true)).toBe(first);
    const payload = buildAnswerPayload([closed, truefalse, fill], rememberFirstAnswer(first, 2, 2, false), checks);
    expect(JSON.stringify(payload.answers)).toBe("[1,0,2]");
    expect(payload.seals).toEqual({});
  });

  it("serializes a mixed attempt in lesson order and matches the server's score", () => {
    const questions = [closed, multi, order, match, typed, { ...task, modelAnswer }];
    const first: ExerciseAnswer[] = [1, [0], [1, 0, 2], [2, 1, 0], "‘Git status’!", response];
    const payload = buildAnswerPayload(questions, first, checks);
    expect(payload).toEqual({ answers: first, seals: { task: graded.seal } });
    const answers = parseExerciseAnswers(JSON.stringify(payload.answers), questions);
    expect(answers).toEqual(first);
    const seals = parseTaskSeals(JSON.stringify(payload.seals));
    const result = scoreExercise(questions, answers!, (id, answer) => seals.get(id) === graded.seal && answer === response ? grade.score : undefined);
    expect(result).toMatchObject({ correct: 5, total: 6 });
    expect(summarizeAnswers(questions, first, checks)).toEqual({ correct: result.correct, total: result.total, mistakes: [1] });
    expect(buildAnswerPayload(questions, rememberFirstAnswer(first, 1, [0, 2], true), checks)).toEqual(payload);
  });

  it("uses server-compatible unanswered values and keeps ungraded tasks out of the totals", () => {
    const questions = [closed, multi, order, match, typed, { ...task, modelAnswer }];
    const pending: TaskChecks = new Map([[task.id, "pending"]]);
    const first: ExerciseAnswer[] = [-1, [], [0], [2, -1, 0], " ", response];
    const payload = buildAnswerPayload(questions, first, pending);
    expect(payload).toEqual({ answers: [-1, [], [], [], "", ""], seals: {} });
    expect(parseExerciseAnswers(JSON.stringify(payload.answers), questions)).toEqual(payload.answers);
    expect(buildAnswerPayload([task], [response.trim()], checks)).toEqual({ answers: [""], seals: {} });
    expect(summarizeAnswers([closed, task, future], [1, response], pending)).toEqual({ correct: 1, total: 1, mistakes: [] });
    expect(summarizeAnswers([task], [response], new Map([[task.id, { ...graded, grade: { ...grade, score: 0.5 } }]])))
      .toEqual({ correct: 0, total: 1, mistakes: [] });
  });
});

describe("question interactions", () => {
  it("toggles multi options in ascending order", () => {
    expect(toggleOption([2, 5], 0)).toEqual([0, 2, 5]);
    expect(toggleOption([0, 2, 5], 2)).toEqual([0, 5]);
  });

  it("uses the number keys to toggle multi selections and select a single closed answer", () => {
    expect(numberKeyAnswer(multi, [1], "6")).toEqual([1, 5]);
    expect(numberKeyAnswer(multi, [1, 5], "6")).toEqual([1]);
    expect(numberKeyAnswer(multi, [], "7")).toBeUndefined();
    expect(numberKeyAnswer(closed, -1, "3")).toBe(2);
    expect(numberKeyAnswer(closed, -1, "4")).toBeUndefined();
    for (const question of [order, match, typed, task, future]) {
      expect(numberKeyAnswer(question, initialAnswer(question), "1")).toBeUndefined();
    }
  });

  it("moves one position at a time and resets to the displayed order", () => {
    const initial = initialAnswer(order) as number[];
    expect(initial).toEqual([0, 1, 2]);
    expect(moveOrderItem(initial, 0, -1)).toBe(initial);
    expect(moveOrderItem(initial, 2, 1)).toBe(initial);
    expect(moveOrderItem(initial, 1, -1)).toEqual([1, 0, 2]);
    expect(moveOrderItem(initial, 1, 1)).toEqual([0, 2, 1]);
    expect(displayOrder(order.items.length)).toEqual(initial);
    expect(initial).toEqual([0, 1, 2]);
  });

  it("reserves selected matches and frees them when cleared", () => {
    let answer = setMatchPair(match, [], 2, 0);
    expect(answer).toEqual([-1, -1, 0]);
    expect(isMatchOptionUsed(answer, 0, 0)).toBe(true);
    expect(isMatchOptionUsed(answer, 2, 0)).toBe(false);
    expect(setMatchPair(match, answer, 1, 0)).toBe(answer);
    answer = setMatchPair(match, answer, 2, -1);
    expect(setMatchPair(match, answer, 1, 0)).toEqual([-1, 0, -1]);
  });

  it("recognizes obvious code prompts or starters and leaves prose alone", () => {
    expect(looksLikeCode(task)).toBe(true);
    expect(looksLikeCode({ prompt: "Напиши код за сортиране." })).toBe(true);
    expect(looksLikeCode({ prompt: "Complete the following", starter: "def format_name(name):" })).toBe(true);
    expect(looksLikeCode({ prompt: "Thank the client for the meeting.", starter: "Dear customer," })).toBe(false);
  });

  it("allows one pending check and one successful grade per task per level", async () => {
    const state: TaskChecks = new Map();
    let settle!: (result: GradeTaskResult) => void;
    const gradeAction = vi.fn(() => new Promise<GradeTaskResult>((resolve) => { settle = resolve; }));
    const pending = checkTaskOnce(state, task, response, gradeAction);
    await expect(checkTaskOnce(state, task, "edited while waiting", gradeAction)).resolves.toBeUndefined();
    expect(gradedTask(state, task.id)).toBeUndefined();
    settle({ ok: true, grade, seal: graded.seal });
    await pending;
    await expect(checkTaskOnce(state, task, "tried after grading", gradeAction)).resolves.toBeUndefined();
    expect(gradeAction).toHaveBeenCalledExactlyOnceWith(task.id, response);
    expect(gradedTask(state, task.id)).toEqual(graded);
  });

  it("releases a failed check so the learner can retry", async () => {
    const state: TaskChecks = new Map();
    const gradeAction = vi.fn<() => Promise<GradeTaskResult>>()
      .mockResolvedValueOnce({ ok: false, reason: "ai_unavailable", error: "Unavailable" })
      .mockRejectedValueOnce(new Error("Connection dropped"))
      .mockResolvedValueOnce({ ok: true, grade, seal: graded.seal });
    await expect(checkTaskOnce(state, task, response, gradeAction)).resolves.toMatchObject({ reason: "ai_unavailable" });
    expect(state.has(task.id)).toBe(false);
    await expect(checkTaskOnce(state, task, response, gradeAction)).rejects.toThrow("Connection dropped");
    expect(state.has(task.id)).toBe(false);
    await expect(checkTaskOnce(state, task, response, gradeAction)).resolves.toMatchObject({ ok: true });
  });
});

describe("teaching order and read-aloud", () => {
  it("matches new questions to the teaching cards using visible items, without answer text", () => {
    const headings = ["Attributes", "Publish", "Fern", "Fruit", "Customers", "Solution marker"];
    const sections: LessonSection[] = headings.map((heading, i) => ({ id: String(i), heading, body: heading, speakable: heading }));
    const questions = [multi, order, match, task, { ...typed, accepted: ["Solution marker"] }, future];
    expect(interactiveLevelPlan(sections, questions).map((step) => step.kind === "learn" ? `s${step.section}` : `q${step.question}`))
      .toEqual(["s0", "q0", "s1", "q1", "s2", "s3", "q2", "s4", "q3", "s5", "q4", "q5"]);
    expect(interactiveLevelPlan(sections, [closed, truefalse, fill])).toEqual(buildLevelPlan(sections, [closed, truefalse, fill]));
  });

  it("reads only the prompts and the display options, steps or sides, with no solutions or rubric", () => {
    const texts = [closed, truefalse, fill, multi, order, match, typed, { ...task, modelAnswer }, future]
      .map((q) => questionVoiceItem(q, learnPlayerEn).text);
    expect(texts).toEqual([
      `${closed.prompt}\nA) A, B) B, C) C`,
      `${truefalse.prompt}\nA) False., B) True.`,
      `Use the ${learnPlayerEn.blank} option.\nA) A, B) B, C) C`,
      `${multi.prompt}\n${multi.options.join(", ")}`,
      `${order.prompt}\n${order.items.join(", ")}`,
      `${match.prompt}\n${match.left.join(", ")}\n${match.right.join(", ")}`,
      typed.prompt, task.prompt, future.prompt,
    ]);
  });

  it("only applies answer commands to closed kinds", () => {
    const answer = { type: "answer", index: 1 } as const;
    const yes = { type: "truefalse", value: true } as const;
    expect(parseCommand("answer 2", "en")).toEqual(answer);
    expect(parseCommand("отговор 2", "bg")).toEqual(answer);
    expect(voiceAnswerIndex(closed, answer, ["True", "False"])).toBe(1);
    expect(voiceAnswerIndex(closed, yes, ["True", "False"])).toBeNull();
    expect(voiceAnswerIndex(truefalse, yes, ["True", "False"])).toBe(1);
    for (const question of [multi, order, match, typed, task, future]) {
      expect(voiceAnswerIndex(question, answer, ["True", "False"])).toBeNull();
      expect(voiceAnswerIndex(question, yes, ["True", "False"])).toBeNull();
    }
  });
});

const noop = () => {};
const renderQuestion = (question: LevelQuestion, props: Partial<ComponentProps<typeof QuestionView>> = {}) => (
  renderToStaticMarkup(createElement(QuestionView, {
    question, answer: initialAnswer(question), checked: false, headingRef: null, letters: learnPlayerEn.letters,
    blankLabel: learnPlayerEn.blank, onAnswer: noop, onCheck: noop, contentLang: "en", copy,
    task: { practiceOnly: false }, ...props,
  }))
);
const renderActions = (props: Partial<ComponentProps<typeof QuestionActions>>) => (
  renderToStaticMarkup(createElement(QuestionActions, {
    copy, actionRef: null, checked: false, right: false, ready: true, pending: false, continueWithoutCheck: false,
    onCheck: noop, onContinue: noop, ...props,
  }))
);

describe("question and action markup", () => {
  it("preserves choice and true/false buttons and the fill-in chips", () => {
    expect(renderQuestion(closed, { answer: 1 })).toContain('data-state="chosen" aria-pressed="true"');
    expect(renderQuestion(closed, { answer: 0, checked: true })).toContain('data-state="wrong" aria-pressed="true" disabled=""');
    expect(renderQuestion(truefalse)).toContain("grid-cols-2");
    expect(renderQuestion(truefalse).match(/aria-pressed="false"/g)).toHaveLength(2);
    expect(renderQuestion(fill)).toContain('role="group" aria-label="Pick the word for the gap"');
    expect(renderQuestion(fill)).toContain('class="g-gap"');
  });

  it("gives multi-select a named checkbox group and marks the three feedback states", () => {
    const open = renderQuestion(multi);
    expect(open).toContain("<legend");
    expect(open).toContain(copy.ask.multi);
    expect(open.match(/type="checkbox"/g)).toHaveLength(6);
    expect(open).toContain('aria-keyshortcuts="6" aria-labelledby="game-option-5-label"');
    expect(open).not.toContain(copy.question.missed);
    const checked = renderQuestion(multi, { answer: [0, 1], checked: true });
    for (const label of [copy.question.chosenRight, copy.question.chosenWrong, copy.question.missed]) expect(checked).toContain(label);
    expect(checked.match(/aria-describedby="game-option-/g)).toHaveLength(3);
  });

  it("labels the order buttons and positions and only reveals the comparison after checking", () => {
    const open = renderQuestion(order);
    expect(open).toContain('aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"');
    expect(open).toContain('aria-label="Step 2 of 3: Draft"');
    expect(open).toContain('aria-label="Move up · Step 2 of 3: Draft"');
    expect(open).toContain('aria-label="Move down · Step 2 of 3: Draft"');
    expect(open).toContain('role="status"');
    expect(open).toContain(copy.question.reset);
    expect(open).not.toContain(copy.question.correctOrder);
    const checked = renderQuestion(order, { checked: true });
    expect(checked).toMatch(/Your order[\s\S]*Review[\s\S]*Draft[\s\S]*Publish[\s\S]*Correct order[\s\S]*Draft[\s\S]*Review[\s\S]*Publish/);
  });

  it("labels match selects, disables options in use and marks every checked pair", () => {
    const open = renderQuestion(match, { answer: [2, -1, -1] });
    expect(open.match(/<select/g)).toHaveLength(3);
    expect(open).toMatch(/<label for="game-pair-0"[^>]*>Apple<\/label><select id="game-pair-0"/);
    expect(open.match(/value="2" disabled=""/g)).toHaveLength(2);
    expect(open).not.toContain(copy.question.mismatched);
    const checked = renderQuestion(match, { answer: [2, 0, 1], checked: true });
    expect(checked.match(/Correct match/g)).toHaveLength(1);
    expect(checked.match(/Incorrect match/g)).toHaveLength(2);
    expect(checked).toMatch(/id="game-pair-1-feedback"[^>]*>Incorrect match[\s\S]*Right answer:[\s\S]*Plant/);
  });

  it("labels the typed input and only reveals the accepted answer after a miss", () => {
    const open = renderQuestion(typed);
    expect(open).toContain('for="game-typed-answer"');
    expect(open).toContain(`maxLength="${QUESTION_LIMITS.typedAnswer}"`);
    expect(open).toContain('autoComplete="off" autoCapitalize="off" spellCheck="false"');
    expect(open).toContain('aria-describedby="game-typed-hint"');
    expect(open).toContain(typed.hint);
    expect(open).not.toContain(typed.accepted[0]);
    expect(renderQuestion(typed, { checked: true, answer: "git diff" })).toContain(typed.accepted[0]);
    expect(renderQuestion(typed, { checked: true, answer: "git status" })).not.toContain(copy.rightAnswer);
  });

  it("shows the rubric, starter and live counter before grading and reveals the model answer with the grade", () => {
    const open = renderQuestion(task);
    expect(open).toContain('for="game-task-answer"');
    expect(open).toContain('aria-describedby="game-task-counter"');
    expect(open).toContain('role="status"');
    expect(open).toContain(`maxLength="${QUESTION_LIMITS.taskAnswer}"`);
    expect(open).toContain("font-mono");
    expect(open).toContain(copy.question.characters(task.starter!.length, QUESTION_LIMITS.taskAnswer));
    expect(open).toMatch(/Returns names[\s\S]*Filters customers[\s\S]*<textarea[^>]*>SELECT name<\/textarea>/);
    expect(open).not.toContain(modelAnswer);
    const checked = renderQuestion(task, { checked: true, task: { graded, practiceOnly: false } });
    expect(checked).toContain("1 of 2 criteria");
    expect(checked).toContain("Not met");
    expect(checked).toContain("Met");
    expect(checked).toContain(grade.feedback);
    expect(checked).toContain(modelAnswer);
    expect(checked).toContain(response);
    expect(checked).toContain('readOnly=""');
  });

  it("renders pending, retry and skip for ungraded tasks and passes through other server messages", () => {
    const unavailable = { ok: false, reason: "ai_unavailable", error: "Internal error" } as const;
    const quota = { ok: false, reason: "quota", error: "Daily limit reached" } as const;
    const pending = renderActions({ pending: true });
    expect(pending).toContain('role="status"');
    expect(pending).toContain(copy.question.grading);
    expect(pending).toMatch(/disabled="">Check<\/button>/);
    expect(renderQuestion(task)).not.toContain("readOnly");
    const retry = renderActions({ error: unavailable });
    expect(retry).toContain("this task won&#x27;t count");
    expect(retry).toMatch(/>Try again<\/button>[\s\S]*>Skip<\/button>/);
    expect(renderActions({ error: quota })).toContain(quota.error);
    expect(renderActions({ error: { ok: false, reason: "invalid", error: "Please edit your answer" } })).toContain("Please edit your answer");
    expect(renderQuestion(task, { task: { practiceOnly: true } })).toContain("It won&#x27;t be graded");
  });

  it("offers Continue for unknown kinds and practice-only tasks, with localized fallback copy", () => {
    expect(renderQuestion(future)).toContain("This question type isn&#x27;t supported here.");
    expect(renderQuestion(future, { copy: learnGameBg })).toContain(learnGameBg.question.unsupported);
    expect(renderQuestion(future)).not.toMatch(/<input|<select|<textarea/);
    for (const question of [future, task]) {
      const actions = renderActions({ ready: false, continueWithoutCheck: canContinueWithoutCheck(question, question === task) });
      expect(actions).toContain(">Continue</button>");
      expect(actions).not.toContain('disabled=""');
      expect(actions).not.toContain(">Check</button>");
    }
    for (const question of [closed, multi, order, match, typed, task]) {
      expect(canContinueWithoutCheck(question, false)).toBe(false);
    }
  });
});

describe("level feedback and recap", () => {
  it("shows the selected option's reason and correct explanation with access to the tutor", () => {
    const question = { ...closed, why: ["Why A is wrong", "Why B works", "Why C is wrong"] };
    const html = renderToStaticMarkup(createElement(WhyWrong, { question, chosen: 0, reminder: "Card reminder", lang: "en", contentLang: "en", onAsk: noop }));
    expect(html).toContain("Why A is wrong");
    expect(html).toContain(closed.explain);
    expect(html).not.toContain("Why C is wrong");
    expect(html).not.toContain("Card reminder");
    expect(html).toContain(` ${copy.askMore}</button>`);
    const older = renderToStaticMarkup(createElement(WhyWrong, { question: closed, chosen: 0, reminder: "Card reminder", lang: "en", contentLang: "en", onAsk: noop }));
    expect(older).toContain("Card reminder");
    expect(older).toContain(copy.askMore);
  });

  it("keeps the lesson recap and shows accuracy only when questions were scored", () => {
    const props: ComponentProps<typeof EndScreen> = {
      lang: "en", lessonId: "lesson", theme: "tech", saved: { state: "unscored" }, stars: 0, xpShown: 0, elapsed: 5000,
      bestCombo: 0, nextHref: null, mapHref: "/path?from=lesson", headingRef: null, review: undefined, concepts: [],
      recap: ["Reuse the checklist."], contentLang: "en",
    };
    const unscored = renderToStaticMarkup(createElement(EndScreen, props));
    expect(unscored).toContain(copy.recapTitle);
    expect(unscored).toContain("Reuse the checklist.");
    expect(unscored).toContain(copy.question.noScore);
    expect(unscored).not.toContain("0%");
    const practice = renderToStaticMarkup(createElement(EndScreen, { ...props, saved: { state: "practice", correct: 2, total: 3 }, stars: 2 }));
    expect(practice).toContain("67%");
    expect(practice).toContain(copy.stars(2));
    expect(practice).toContain("Reuse the checklist.");
  });
});
