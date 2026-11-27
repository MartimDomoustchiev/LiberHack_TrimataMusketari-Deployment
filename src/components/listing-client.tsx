"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, Link2 } from "lucide-react";
import { markViewed } from "@/app/actions/listings";
import { roundIcon } from "@/components/ui";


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
    <Link href={href} className="inline-flex min-h-10 shrink-0 items-center rounded-full bg-brand px-5 text-sm font-bold text-brand-fg hover:brightness-110">
      {children}
    </Link>
  );
}
