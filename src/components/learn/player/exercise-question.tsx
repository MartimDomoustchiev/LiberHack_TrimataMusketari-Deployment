import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { Fragment, useEffect, useId, useRef, type Ref } from "react";
import { btn, btnGhost } from "@/components/ui";
import type { ExerciseQuestion as Question } from "@/lib/contracts";
import { DICTS, type Lang } from "@/lib/i18n/dictionaries";

type Props = {
  question: Question;
  lang: Lang;
  contentLang: Lang;
  chosen: number;
  checked: boolean;
  headingRef: Ref<HTMLHeadingElement>;
  onAnswer: (index: number) => void;
  onContinue: () => void;
  onBack: () => void;
};

export function ExerciseQuestion({ question, lang, contentLang, chosen, checked, headingRef, onAnswer, onContinue, onBack }: Props) {
  const id = useId();
  const copy = DICTS[lang].learn.player;
  const spoken = DICTS[contentLang].learn.player;
  const actionRef = useRef<HTMLButtonElement>(null);
  const correct = checked && chosen === question.answer;

  useEffect(() => {
    if (checked) actionRef.current?.focus();
  }, [checked]);

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        onContinue();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
        if (event.repeat) {
          event.preventDefault();
        } else if (!(event.target instanceof HTMLButtonElement)) {
          event.preventDefault();
          onContinue();
        }
      }}
    >
      <h2 id={`${id}-prompt`} ref={headingRef} tabIndex={-1} lang={contentLang} className="scroll-mt-24 text-xl leading-snug font-bold wrap-anywhere sm:text-2xl">
        {question.kind === "fill" ? question.prompt.split("___").map((part, index) => (
          <Fragment key={index}>
            {index > 0 && (
              <span className="rounded-md bg-sun-soft px-2 py-0.5 text-sun-ink decoration-sun underline underline-offset-4">
                {question.options[chosen] ?? <><span aria-hidden="true">___</span><span className="sr-only">{spoken.blank}</span></>}
              </span>
            )}
            {part}
          </Fragment>
        )) : question.prompt}
      </h2>

      <fieldset className="grid min-w-0 gap-2.5" aria-labelledby={`${id}-prompt`} disabled={checked} lang={contentLang}>
        {question.options.map((option, index) => (
          <label key={index} className={`flex min-h-12 min-w-0 items-start gap-3 rounded-xl border px-3.5 py-3 text-sm font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand sm:text-base ${
            chosen === index ? "border-accent bg-brand-soft text-flame-ink" : "border-border bg-surface-2 text-heading"
          } ${checked ? "" : "cursor-pointer hover:border-accent"}`}>
            <input type="radio" name={id} value={index} className="mt-0.5 size-4 shrink-0" checked={chosen === index} onChange={() => onAnswer(index)} />
            <span className="min-w-0 wrap-anywhere"><span className="font-bold" aria-hidden="true">{spoken.letters[index]}) </span>{option}</span>
          </label>
        ))}
      </fieldset>

      <div aria-live="polite" aria-atomic="true">
        {checked && (
          <div className={`space-y-1 rounded-xl px-4 py-3 text-sm wrap-anywhere ${correct ? "bg-lagoon-soft text-lagoon-ink" : "bg-sun-soft text-sun-ink"}`}>
            <p className="font-bold">{correct ? copy.correct : copy.incorrect}</p>
            {!correct && <p><strong>{copy.correctAnswer}</strong> <span lang={contentLang}>{question.options[question.answer]}</span></p>}
            {question.explain && <p lang={contentLang}>{question.explain}</p>}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
        <button type="button" onClick={onBack} className={`${btnGhost} min-h-11`}>
          <ArrowLeft size={16} aria-hidden="true" /> {copy.back}
        </button>
        <button ref={actionRef} type="submit" disabled={chosen < 0} className={`${btn} min-h-11`}>
          {checked ? copy.continue : copy.check}
          {checked ? <ArrowRight size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
        </button>
      </div>
    </form>
  );
}
