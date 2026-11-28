"use client";

import Link from "next/link";
import { useActionState, useEffect, useOptimistic, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { Bookmark, BookmarkCheck, Check, Link2, Plus } from "lucide-react";
import { addSkillsToPath, markViewed, toggleSaved } from "@/app/actions/listings";
import { SubmitButton } from "@/components/action-form";
import { roundIcon, textLink } from "@/components/ui";
import type { AddSkillsState } from "@/lib/listings";

function SaveButton({ on, label }: { on: boolean; label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      // off while the save runs, so a double click can't save and unsave
      disabled={pending}
      aria-pressed={on}
      aria-label={label}
      title={label}
      className={`${roundIcon} disabled:cursor-wait ${on ? "border-accent text-flame-ink" : ""}`}
    >
      {on ? <BookmarkCheck size={18} aria-hidden="true" /> : <Bookmark size={18} aria-hidden="true" />}
    </button>
  );
}

/** Save for later. The icon changes at once; the save follows in the background. */
export function SaveToggle({ listingId, saved, label }: { listingId: string; saved: boolean; label: string }) {
  const [on, setOn] = useOptimistic(saved);
  return (
    <form
      action={async () => {
        const next = !on;
        setOn(next);
        await toggleSaved(listingId, next);
      }}
    >
      <SaveButton on={on} label={label} />
    </form>
  );
}

type AddSkillsLabels = { button: string; addedOne: string; addedMany: string; already: string; seePath: string };

/** "Add them to my path": answers on the spot, with a link to the path, instead of changing nothing visible. */
export function AddSkillsButton({ listingId, labels, alreadyOnPath }: { listingId: string; labels: AddSkillsLabels; alreadyOnPath: boolean }) {
  const [state, formAction] = useActionState(addSkillsToPath.bind(null, listingId), undefined as AddSkillsState);
  const added = state && "added" in state ? state.added : null;
  if (alreadyOnPath || added !== null) {
    const text = added && added > 0 ? (added === 1 ? labels.addedOne : labels.addedMany.replace("{n}", String(added))) : labels.already;
    return (
      <p role="status" className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-success-soft px-3 py-2 text-sm text-success">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <Check size={15} strokeWidth={3} aria-hidden="true" /> {text}
        </span>
        <Link href="/path" className={`${textLink} font-bold underline underline-offset-2`}>
          {labels.seePath} →
        </Link>
      </p>
    );
  }
  return (
    <form action={formAction} className="mt-4">
      <SubmitButton className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-brand hover:underline">
        <Plus size={16} aria-hidden="true" /> {labels.button}
      </SubmitButton>
      {state && "error" in state && (
        <p role="alert" className="mt-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}


/** Copies the listing's address. Falls back to selecting nothing silently if the browser refuses. */
export function CopyLinkButton({ label, copiedLabel }: { label: string; copiedLabel: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={roundIcon}
      aria-label={copied ? copiedLabel : label}
      title={copied ? copiedLabel : label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(window.location.href.split("?")[0]);
          setCopied(true);
          setTimeout(() => setCopied(false), 2500);
        } catch {
          /* clipboard blocked: nothing to do */
        }
      }}
    >
      {copied ? <Check size={18} aria-hidden="true" /> : <Link2 size={18} aria-hidden="true" />}
      <span className="sr-only" aria-live="polite">{copied ? copiedLabel : ""}</span>
    </button>
  );
}

/**
 * Slim bar that slides in at the top once the main "Apply" button has scrolled out of view,
 * so applying is always one tap away on long descriptions.
 */
export function StickyApplyBar({ anchorId, children }: { anchorId: string; children: ReactNode }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = document.getElementById(anchorId);
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setShow(!entry.isIntersecting && entry.boundingClientRect.top < 0), { rootMargin: "-72px 0px 0px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [anchorId]);
  return (
    <div
      aria-hidden={!show}
      inert={!show}
      className={`no-print fixed inset-x-0 top-0 z-30 border-b border-border bg-surface/95 shadow-card backdrop-blur-lg transition duration-200 ${show ? "translate-y-0 opacity-100" : "-translate-y-full opacity-0"}`}
    >
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">{children}</div>
    </div>
  );
}

/** Marks new applications as viewed once the employer actually opens the page in a browser. */
export function MarkViewed({ listingId, pending }: { listingId: string; pending: boolean }) {
  const router = useRouter();
  const done = useRef(false);
  useEffect(() => {
    if (!pending || done.current) return;
    done.current = true;
    markViewed(listingId).then(() => router.refresh(), () => {});
  }, [listingId, pending, router]);
  return null;
}

export function BarLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-brand px-5 text-sm font-bold text-brand-fg hover:brightness-110">
      {children}
    </Link>
  );
}
