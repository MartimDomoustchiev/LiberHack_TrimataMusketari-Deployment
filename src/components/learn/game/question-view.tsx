import { Check, X } from "lucide-react";
import type { ReactNode, Ref } from "react";
import type { ExerciseAnswer, ExerciseQuestion } from "@/lib/contracts";
import type { Lang } from "@/lib/i18n/dictionaries";
import type { learnGameEn } from "@/lib/i18n/learn-game";
import type { LevelQuestion } from "@/lib/learn/answer-state";
import { fillParts } from "@/lib/learn/game";
import { isClosedQuestion } from "@/lib/learn/questions";
import { QuestionMatch } from "./question-match";
import { QuestionMulti } from "./question-multi";
import { QuestionOrder } from "./question-order";
import { QuestionTask, type TaskFeedback } from "./question-task";
import { QuestionTyped } from "./question-typed";

export function QuestionView({ question, answer, checked, headingRef, letters, blankLabel, onAnswer, onCheck, contentLang, copy, task, feedback }: {
  question: LevelQuestion;
  answer: ExerciseAnswer;
  checked: boolean;
  headingRef: Ref<HTMLHeadingElement>;
  letters: readonly string[];
  blankLabel: string;
  onAnswer: (answer: ExerciseAnswer) => void;
  onCheck: () => void;
  contentLang: Lang;
  copy: typeof learnGameEn;
  task: TaskFeedback;
  feedback?: ReactNode;
}) {
  if (isClosedQuestion(question)) {
    const kind = question.kind === "fill" && !fillParts(question) ? "choice" : question.kind;
    return (
      <>
        <p className="mb-2 text-sm font-extrabold uppercase tracking-wide text-accent-text">{copy.ask[kind]}</p>
        <ClosedQuestionView question={question} contentLang={contentLang} chosen={typeof answer === "number" ? answer : -1}
          checked={checked} headingRef={headingRef} letters={letters} onChoose={onAnswer} onClear={() => onAnswer(-1)}
          pickLabel={copy.pickWord} blankLabel={blankLabel} />
      </>
    );
  }

  const fields = { checked, onAnswer, copy, contentLang };
  const indexes = Array.isArray(answer) ? answer : [];
  const text = typeof answer === "string" ? answer : "";
  return (
    <div className="space-y-4">
      {(question.kind === "order" || question.kind === "typed" || question.kind === "task") && (
        <p className="text-sm font-extrabold uppercase tracking-wide text-accent-text">{copy.ask[question.kind]}</p>
      )}
      <h2 id="game-q" ref={headingRef} tabIndex={-1} lang={contentLang}
        className="text-2xl leading-snug font-extrabold text-heading outline-none wrap-anywhere sm:text-3xl">{question.prompt}</h2>
      {feedback}
      {question.kind === "multi" ? <QuestionMulti {...fields} question={question} answer={indexes} />
        : question.kind === "order" ? <QuestionOrder {...fields} question={question} answer={indexes} />
        : question.kind === "match" ? <QuestionMatch {...fields} question={question} answer={indexes} />
        : question.kind === "typed" ? <QuestionTyped {...fields} question={question} answer={text} onCheck={onCheck} />
        : question.kind === "task" ? <QuestionTask {...fields} question={question} answer={text} feedback={task} />
        : <p className="rounded-xl bg-surface-2 p-4 text-muted">{copy.question.unsupported}</p>}
    </div>
  );
}

function ClosedQuestionView({ question, contentLang, chosen, checked, headingRef, letters, onChoose, onClear, pickLabel, blankLabel }: {
  question: ExerciseQuestion;
  contentLang: Lang;
  chosen: number;
  checked: boolean;
  headingRef: Ref<HTMLHeadingElement>;
  letters: readonly string[];
  onChoose: (i: number) => void;
  onClear: () => void;
  pickLabel: string;
  blankLabel: string;
}) {
  const state = (i: number) => {
    if (!checked) return chosen === i ? "chosen" : "idle";
    if (i === question.answer) return "right";
    if (i === chosen) return "wrong";
    return "dim";
  };
  const gap = fillParts(question);

  if (gap) {
    return (
      <div className="space-y-6" lang={contentLang}>
        <h2 id="game-q" ref={headingRef} tabIndex={-1} className="text-2xl leading-[1.9] font-extrabold text-heading outline-none wrap-anywhere sm:text-3xl">
          {gap[0]}
          <button type="button" disabled={checked || chosen < 0} onClick={onClear} data-filled={chosen >= 0}
            className="g-gap" aria-label={chosen >= 0 ? question.options[chosen] : blankLabel}>
            {chosen >= 0 ? question.options[chosen] : <span aria-hidden="true">&nbsp;</span>}
          </button>
          {gap[1]}
        </h2>
        <div role="group" aria-label={pickLabel} className="stagger flex flex-wrap gap-3">
          {question.options.map((o, i) => (
            <button key={i} type="button" className="g-tile w-auto! min-w-24 justify-center" data-state={chosen === i && !checked ? "dim" : state(i)}
              aria-pressed={chosen === i} disabled={checked} onClick={() => onChoose(i)}>
              {o}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (question.kind === "truefalse" && question.options.length === 2) {
    return (
      <div className="space-y-6" lang={contentLang}>
        <h2 id="game-q" ref={headingRef} tabIndex={-1} className="text-2xl leading-snug font-extrabold text-heading outline-none wrap-anywhere sm:text-3xl">{question.prompt}</h2>
        <div className="stagger grid grid-cols-2 gap-3">
          {question.options.map((o, i) => (
            <button key={i} type="button" className="g-tile min-h-28! flex-col justify-center text-lg" data-state={state(i)} aria-pressed={chosen === i} disabled={checked} onClick={() => onChoose(i)}>
              <span aria-hidden="true" className={`flex size-11 items-center justify-center rounded-full ${i === 0 ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}>
                {i === 0 ? <Check size={24} strokeWidth={3} /> : <X size={24} strokeWidth={3} />}
              </span>
              {o}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6" lang={contentLang}>
      <h2 id="game-q" ref={headingRef} tabIndex={-1} className="text-2xl leading-snug font-extrabold text-heading outline-none wrap-anywhere sm:text-3xl">
        {question.kind === "fill" ? question.prompt.replaceAll("___", "_____") : question.prompt}
      </h2>
      <div className="stagger grid gap-3">
        {question.options.map((o, i) => (
          <button key={i} type="button" className="g-tile" data-state={state(i)} aria-pressed={chosen === i} disabled={checked} onClick={() => onChoose(i)}>
            <span className="g-key" aria-hidden="true">{letters[i] ?? i + 1}</span>
            <span className="min-w-0 flex-1 wrap-anywhere">{o}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

