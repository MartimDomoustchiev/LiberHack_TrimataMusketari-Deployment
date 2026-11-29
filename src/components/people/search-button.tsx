"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { btn } from "@/components/ui";
import "@/styles/people.css";

/**
 * The search submit button: when pressed, its icon turns into a spinner right away (feedback inside 100ms) while the page
 * loads the results. It stays enabled so the form still submits normally; the busy state clears if the page comes back from the cache.
 */
export function SearchButton({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const clear = () => setBusy(false);
    window.addEventListener("pageshow", clear);
    return () => window.removeEventListener("pageshow", clear);
  }, []);
  return (
    <button type="submit" onClick={() => setBusy(true)} aria-busy={busy} className={`${btn} w-full sm:w-auto`}>
      {busy ? <Loader2 size={16} className="people-search-spin" aria-hidden="true" /> : icon}
      {children}
    </button>
  );
}
