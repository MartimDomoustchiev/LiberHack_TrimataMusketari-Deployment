import type { MatchQuestion } from "@/lib/contracts";
import { isMatchOptionUsed, setMatchPair } from "@/lib/learn/answer-state";
import { answerField, type QuestionFields } from "./question-fields";

export function QuestionMatch({ question, answer, checked, onAnswer, copy, contentLang }: QuestionFields<MatchQuestion, number[]>) {
  const t = copy.question;
  return (
    <fieldset className="stagger grid min-w-0 gap-3" disabled={checked}>
      <legend className="mb-2 text-sm font-extrabold text-accent-text">{copy.ask.match}</legend>
      {question.left.map((item, left) => {
        const id = `game-pair-${left}`;
        const correct = checked && answer[left] === question.pairs[left];
        return (
          <div key={left} className="g-tile motion-reduce:transition-none">
            <div className="grid w-full min-w-0 items-center gap-2 sm:grid-cols-2">
              <label htmlFor={id} className="min-w-0 wrap-anywhere" lang={contentLang}>{item}</label>
              <select id={id} className={answerField} value={answer[left] ?? -1}
                aria-describedby={checked ? `${id}-feedback` : undefined}
                onChange={(event) => onAnswer(setMatchPair(question, answer, left, Number(event.target.value)))}>
                <option value={-1}>{t.chooseMatch}</option>
                {question.right.map((option, right) => (
                  <option key={right} value={right} disabled={isMatchOptionUsed(answer, left, right)} lang={contentLang}>{option}</option>
                ))}
              </select>
              <div className="empty:hidden sm:col-span-2" aria-live="polite">
                {checked && (
                  <p id={`${id}-feedback`} className={`rounded-lg px-3 py-2 text-sm wrap-anywhere ${correct ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}>
                    {correct ? t.matched : t.mismatched}
                    {!correct && <span className="block text-heading">{copy.rightAnswer} <span lang={contentLang}>{question.right[question.pairs[left]]}</span></span>}
                  </p>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </fieldset>
  );
}
