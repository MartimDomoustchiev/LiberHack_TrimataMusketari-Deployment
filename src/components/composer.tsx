"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { input } from "@/components/ui";
import "@/styles/jobs.css";

/**
 * The card around a message form. It watches the form's submit button (the form itself is not changed):
 * while a message is going out the button shows a small spinner, when it was delivered the card settles with a soft
 * ring, and when the server refused it the card shakes once.
 */
export function Composer({ children }: { children: ReactNode }) {
  const card = useRef<HTMLDivElement>(null);
  const [send, setSend] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const wasBusy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const look = useCallback(() => {
    const el = card.current;
    if (!el) return;
    const busy = Boolean(el.querySelector('button[aria-busy="true"]'));
    if (busy) {
      wasBusy.current = true;
      clearTimeout(timer.current);
      setSend("sending");
    } else if (wasBusy.current) {
      wasBusy.current = false;
      setSend(el.querySelector('[role="alert"]') ? "error" : "sent");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setSend("idle"), 900);
    }
  }, []);

  useEffect(() => {
    const el = card.current;
    if (!el) return;
    const observer = new MutationObserver(look);
    observer.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-busy"] });
    return () => {
      observer.disconnect();
      clearTimeout(timer.current);
    };
  }, [look]);

  return (
    <div ref={card} data-send={send} className="jb-composer sticky bottom-3 z-10 rounded-2xl border border-border bg-surface p-4 shadow-lift sm:p-6">
      {children}
    </div>
  );
}

/**
 * A message box that grows with what is typed (from two lines up to about eight) and eases to its new height.
 * It is a normal text area in the form: same id, name and limits. A hidden copy of the text measures the height.
 */
export function GrowTextarea({ id, name, maxLength, required }: { id: string; name: string; maxLength: number; required?: boolean }) {
  const area = useRef<HTMLTextAreaElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const floor = useRef(0);
  const [text, setText] = useState("");

  useEffect(() => {
    if (area.current) floor.current = area.current.offsetHeight;
  }, []);
  useEffect(() => {
    const a = area.current;
    const m = mirror.current;
    if (!a || !m) return;
    const next = Math.min(Math.max(m.offsetHeight, floor.current), 208);
    a.style.height = `${next}px`;
    a.style.overflowY = m.offsetHeight > 208 ? "auto" : "hidden";
  }, [text]);

  return (
    <div className="jb-grow">
      <textarea
        ref={area}
        id={id}
        name={name}
        rows={2}
        maxLength={maxLength}
        required={required}
        onInput={(e) => setText(e.currentTarget.value)}
        className={input}
      />
      <div ref={mirror} aria-hidden="true" className={`${input} jb-mirror`}>{text + "​"}</div>
    </div>
  );
}
