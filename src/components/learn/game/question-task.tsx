import { Check, X } from "lucide-react";
import { looksLikeCode, type GradedTask, type LevelTask } from "@/lib/learn/answer-state";
import { QUESTION_LIMITS } from "@/lib/learn/questions";
import { answerField, type QuestionFields } from "./question-fields";

export type TaskFeedback = {
  graded?: GradedTask;
  practiceOnly: boolean;
};

export function QuestionTask({
  question, answer, checked, onAnswer, copy, contentLang, feedback,
}: QuestionFields<LevelTask, string> & { feedback: TaskFeedback }) {
  const t = copy.question;
  const { graded, practiceOnly } = feedback;
  const limit = QUESTION_LIMITS.taskAnswer;
  const monospace = looksLikeCode(question) ? "font-mono" : "";
  const grade = graded?.grade;
  const submitted = graded?.answer ?? answer;

  return (
    <div className="space-y-4">
      {!checked && (
        <div className="rounded-2xl border-2 border-border bg-surface p-4">
          <h3 className="font-bold text-heading">{t.rubric}</h3>
          <ul aria-label={t.rubric} className="mt-2 space-y-2" role="list">
            {question.rubric.map((text) => (
              <li key={text} className="flex items-start gap-2">
                <span className="mt-1 size-4 shrink-0 rounded border-2 border-muted" aria-hidden="true" />
                <span className="wrap-anywhere" lang={contentLang}>{text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="space-y-2">
        <label htmlFor="game-task-answer" className="block font-bold text-heading">{t.answer}</label>
        <textarea id="game-task-answer" rows={5} value={submitted} readOnly={checked} maxLength={limit}
          lang={contentLang} className={`${answerField} ${monospace} resize-y`} aria-describedby="game-task-counter"
          onChange={(event) => onAnswer(event.target.value)} />
        <p role="status" id="game-task-counter" className="text-sm text-muted">{t.characters(submitted.length, limit)}</p>
      </div>
      {practiceOnly && <p className="text-sm text-muted">{t.practiceTask}</p>}
      {checked && grade && (
        <div className="space-y-3 rounded-2xl border-2 border-border bg-surface p-4">
          <h3 className="font-extrabold text-heading">{t.criteriaScore(grade.criteria.filter((criterion) => criterion.met).length, grade.criteria.length)}</h3>
          <ul className="space-y-2" role="list">
            {grade.criteria.map(({ text, met }) => (
              <li key={text} className="flex items-start gap-2">
                {met ? <Check size={18} className="mt-0.5 shrink-0 text-success" aria-hidden="true" /> : <X size={18} className="mt-0.5 shrink-0 text-danger" aria-hidden="true" />}
                <span className="wrap-anywhere"><span className="font-bold">{met ? t.met : t.unmet}</span> · <span lang={contentLang}>{text}</span></span>
              </li>
            ))}
          </ul>
          <p className="whitespace-pre-wrap wrap-anywhere" lang={contentLang}>{grade.feedback}</p>
          <div className="rounded-xl bg-surface-2 p-3">
            <h4 className="mb-1 font-bold text-heading">{t.modelAnswer}</h4>
            <p className={`whitespace-pre-wrap wrap-anywhere ${monospace}`} lang={contentLang}>{grade.modelAnswer}</p>
          </div>
        </div>
      )}
    </div>
  );
}
