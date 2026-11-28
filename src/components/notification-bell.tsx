"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Bell, ClipboardList, MessageCircle, UserPlus, Users } from "lucide-react";
import { markNotificationsSeen } from "@/app/actions/notifications";
import type { NotificationItem, NotificationKind } from "@/lib/notifications";

const ICONS: Record<NotificationKind, typeof Bell> = { messages: MessageCircle, connection: UserPlus, application: ClipboardList, applicant: Users };

export type BellLabels = { title: string; none: string; aria: string };

/**
 * The bell in the header. The badge counts what is new since the bell was last opened; opening it
 * clears the badge (the list stays, so the person can still read and follow each item).
 */
export function NotificationBell({ items, unread, labels }: { items: NotificationItem[]; unread: number; labels: BellLabels }) {
  const id = useId();
  const [seen, setSeen] = useState(false);
  const count = seen ? 0 : unread;

  return (
    <div className="relative">
      <button
        type="button"
        popoverTarget={id}
        aria-label={labels.aria}
        title={labels.title}
        className="relative flex size-11 items-center justify-center rounded-full text-muted transition hover:bg-surface-2 hover:text-heading"
      >
        <Bell size={19} aria-hidden="true" />
        {count > 0 && (
          <span className="absolute right-0.5 top-0.5 flex min-w-4.5 items-center justify-center rounded-full bg-brand px-1 text-xs font-bold leading-4 text-brand-fg ring-2 ring-surface" aria-hidden="true">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>
      <div
        id={id}
        popover="auto"
        role="group"
        aria-label={labels.title}
        onToggle={(event) => {
          if ((event.currentTarget as HTMLElement).matches(":popover-open") && unread > 0 && !seen) {
            setSeen(true);
            void markNotificationsSeen();
          }
        }}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("a")) event.currentTarget.hidePopover();
        }}
        className="menu-pop fixed inset-auto right-3 top-16 m-0 max-h-[calc(100dvh-5rem-var(--bottom-tab-space,0px))] w-80 max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-surface p-2 text-heading shadow-lift md:top-18"
      >
        <p className="px-3 pb-1 pt-2 font-heading text-sm font-bold">{labels.title}</p>
        {items.length === 0 ? (
          <p className="px-3 pb-3 pt-1 text-sm text-muted">{labels.none}</p>
        ) : (
          <ul>
            {items.map((item) => {
              const Icon = ICONS[item.kind];
              return (
                <li key={item.id}>
                  <Link href={item.href} prefetch={false} className="flex items-start gap-3 rounded-xl px-3 py-2.5 hover:bg-surface-2">
                    <span className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full ${item.unread && !seen ? "bg-brand-soft text-flame-ink" : "bg-surface-2 text-muted"}`}>
                      <Icon size={15} aria-hidden="true" />
                    </span>
                    <span className={`min-w-0 flex-1 text-sm leading-snug ${item.unread && !seen ? "font-bold text-heading" : "text-foreground"}`}>{item.text}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
