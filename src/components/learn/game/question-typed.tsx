import type { TypedQuestion } from "@/lib/contracts";
import { checkAnswer } from "@/lib/learn/answer-state";
import { QUESTION_LIMITS } from "@/lib/learn/questions";
import { answerField, type QuestionFields } from "./question-fields";

export function QuestionTyped({
  question, answer, checked, onAnswer, onCheck, copy, contentLang,
}: QuestionFields<TypedQuestion, string> & { onCheck: () => void }) {
  const t = copy.question;
  return (
    <div className="space-y-2">
      <label htmlFor="game-typed-answer" className="block font-bold text-heading">{t.answer}</label>
      <input id="game-typed-answer" type="text" value={answer} readOnly={checked} lang={contentLang}
        className={answerField} maxLength={QUESTION_LIMITS.typedAnswer}
        autoComplete="off" autoCapitalize="off" spellCheck={false}
        aria-describedby={question.hint ? "game-typed-hint" : undefined}
        onChange={(event) => onAnswer(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing || event.repeat) return;
          event.preventDefault();
          if (!checked) onCheck();
        }}
      />
      {question.hint && <p id="game-typed-hint" className="text-sm text-muted">{t.hint} · <span lang={contentLang}>{question.hint}</span></p>}
      <div aria-live="polite" className="empty:hidden">
        {checked && !checkAnswer(question, answer) && (
          <p className="rounded-xl bg-success-soft px-3 py-2 font-bold text-heading wrap-anywhere">
            {copy.rightAnswer} <span lang={contentLang}>{question.accepted[0]}</span>
          </p>
        )}
      </div>
    </div>
  );
}
