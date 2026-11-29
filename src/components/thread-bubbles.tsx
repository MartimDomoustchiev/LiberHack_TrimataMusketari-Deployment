"use client";

import { useState } from "react";
import { formatMoment } from "@/lib/dates";
import type { Message } from "@/lib/types";
import "@/styles/jobs.css";

/**
 * The messages of a conversation. Each bubble slides in from its own side (mine from the right, theirs from the left)
 * with a small overshoot, and its time arrives a beat later. The messages that are there when the page opens come in
 * one after the other (the last eight; older ones are simply there); a message that arrives later comes in on its own,
 * without waiting for a turn.
 */
export function ThreadBubbles({ messages, me, locale, label, emptyText }: {
  messages: Message[];
  me: string;
  locale: string;
  label: string;
  emptyText: string;
}) {
  // what was on the page at the start: kept as state so it never changes while the page stays open
  const [first] = useState(() => new Map(messages.map((m, i) => [m.id, i])));
  const shownFrom = Math.max(0, first.size - 8);
  return (
    <ul className="space-y-2" aria-label={label}>
      {messages.map((m) => {
        const mine = m.sender_id === me;
        const startIndex = first.get(m.id);
        const old = startIndex !== undefined && startIndex < shownFrom;
        const turn = startIndex === undefined ? 0 : Math.max(0, startIndex - shownFrom);
        return (
          <li key={m.id} className={mine ? "flex justify-end" : "flex justify-start"}>
            <div
              className={`jb-bub max-w-[80%] whitespace-pre-wrap rounded-3xl px-4 py-2.5 text-sm shadow-card ${mine ? "rounded-br-md bg-brand text-brand-fg" : "rounded-bl-md border border-border bg-surface"}`}
              data-mine={mine}
              data-still={old}
              style={{ "--i": turn } as React.CSSProperties}
            >
              {m.body}
              <p className={`jb-when mt-1 text-xs ${mine ? "opacity-70" : "text-muted"}`}>{formatMoment(locale, m.created_at)}</p>
            </div>
          </li>
        );
      })}
      {messages.length === 0 && <p className="text-sm text-muted">{emptyText}</p>}
    </ul>
  );
}
