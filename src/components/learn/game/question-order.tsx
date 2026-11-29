import { ArrowDown, ArrowUp } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import type { OrderQuestion } from "@/lib/contracts";
import { displayOrder, moveOrderItem } from "@/lib/learn/answer-state";
import { questionFocus, type QuestionFields } from "./question-fields";

export function QuestionOrder({ question, answer, checked, onAnswer, copy, contentLang }: QuestionFields<OrderQuestion, number[]>) {
  const t = copy.question;
  const [announcement, setAnnouncement] = useState("");
  const focusAfterMove = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    // Moving a focused node in the DOM can drop focus even with stable React keys.
    focusAfterMove.current?.focus();
    focusAfterMove.current = null;
  }, [answer]);

  function move(position: number, offset: -1 | 1, target: HTMLElement) {
    const next = moveOrderItem(answer, position, offset);
    if (next === answer) return;
    focusAfterMove.current = target;
    onAnswer(next);
    setAnnouncement(t.stepPosition(position + offset + 1, answer.length, question.items[answer[position]]));
  }

  if (checked) {
    return (
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        {([[t.yourOrder, answer], [t.correctOrder, question.order]] as const).map(([label, sequence]) => (
          <div key={label} className="min-w-0 rounded-2xl border-2 border-border bg-surface p-3 sm:p-4">
            <h3 className="mb-2 font-bold text-heading">{label}</h3>
            <ol className="list-decimal space-y-1 pl-5 wrap-anywhere" lang={contentLang}>
              {sequence.map((item) => <li key={item}>{question.items[item]}</li>)}
            </ol>
          </div>
        ))}
      </div>
    );
  }

  const moveButton = `flex size-11 items-center justify-center rounded-lg border-2 border-border bg-surface-2 text-heading aria-disabled:opacity-50 ${questionFocus}`;

  return (
    <div className="space-y-3">
      <ol role="list" aria-labelledby="game-q" className="stagger space-y-3">
        {answer.map((item, position) => {
          const step = question.items[item];
          const positionText = t.stepPosition(position + 1, answer.length, step);
          return (
            <li key={item} tabIndex={0} aria-label={positionText} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
              className={`g-tile ${questionFocus} motion-reduce:transition-none`}
              onKeyDown={(event) => {
                if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
                event.preventDefault();
                if (event.target instanceof HTMLElement) move(position, event.key === "ArrowUp" ? -1 : 1, event.target);
              }}>
              <span className="g-key" aria-hidden="true">{position + 1}</span>
              <span className="min-w-0 flex-1 wrap-anywhere" lang={contentLang}>{step}</span>
              <div className="flex shrink-0 gap-1">
                <button type="button" className={moveButton} aria-disabled={position === 0} title={t.moveUp}
                  aria-label={`${t.moveUp} · ${positionText}`} onClick={(event) => move(position, -1, event.currentTarget)}>
                  <ArrowUp size={18} aria-hidden="true" />
                </button>
                <button type="button" className={moveButton} aria-disabled={position === answer.length - 1} title={t.moveDown}
                  aria-label={`${t.moveDown} · ${positionText}`} onClick={(event) => move(position, 1, event.currentTarget)}>
                  <ArrowDown size={18} aria-hidden="true" />
                </button>
              </div>
            </li>
          );
        })}
      </ol>
      <button type="button" className="g-btn g-btn-ghost motion-reduce:transition-none" onClick={() => {
        onAnswer(displayOrder(question.items.length));
        setAnnouncement(t.orderReset);
      }}>{t.reset}</button>
      <p role="status" aria-atomic="true" className="sr-only">{announcement}</p>
    </div>
  );
}
