import type { MultiQuestion } from "@/lib/contracts";
import { toggleOption } from "@/lib/learn/answer-state";
import type { QuestionFields } from "./question-fields";

export function QuestionMulti({ question, answer, checked, onAnswer, copy, contentLang }: QuestionFields<MultiQuestion, number[]>) {
  return (
    <fieldset className="stagger grid min-w-0 gap-3" disabled={checked}>
      <legend className="mb-2 text-sm font-extrabold text-accent-text">{copy.ask.multi}</legend>
      {question.options.map((option, index) => {
        const chosen = answer.includes(index);
        const right = checked && question.correct.includes(index);
        const mark = !checked ? undefined : chosen
          ? (right ? copy.question.chosenRight : copy.question.chosenWrong)
          : (right ? copy.question.missed : undefined);
        const state = checked ? (right ? "right" : chosen ? "wrong" : "idle") : chosen ? "chosen" : "idle";
        const labelId = `game-option-${index}-label`;
        const markId = `game-option-${index}-mark`;

        return (
          <label key={index} data-state={state}
            className="g-tile has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent motion-reduce:animate-none motion-reduce:transition-none">
            <input type="checkbox" className="peer sr-only" name={question.id} value={index} checked={chosen}
              aria-keyshortcuts={String(index + 1)} aria-labelledby={labelId} aria-describedby={mark ? markId : undefined}
              onChange={() => onAnswer(toggleOption(answer, index))} />
            <span aria-hidden="true" className="g-key peer-checked:bg-heading peer-checked:text-background">{index + 1}</span>
            <span className="min-w-0 flex-1 wrap-anywhere">
              <span id={labelId} lang={contentLang}>{option}</span>
              {mark && <span id={markId} className="block text-sm font-bold">{mark}</span>}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
