"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * A thin bar at the very top while a page is on its way (visibility of system status). It starts when an internal link to
 * another page is clicked, creeps toward 85% and completes when the address changes. A navigation that ends inside ~150ms never
 * shows it (the opacity delay in .nav-progress); one that never changes the address gives up after 8s.
 */
export function NavProgress() {
  const pathname = usePathname();
  const bar = useRef<HTMLDivElement>(null);
  const timers = useRef<{ giveUp?: number; reset?: number }>({});
  const finish = useRef<() => void>(() => {});

  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const t = timers.current;
    const stop = () => {
      window.clearTimeout(t.giveUp);
      window.clearTimeout(t.reset);
    };
    finish.current = () => {
      if (el.dataset.state !== "loading") return;
      stop();
      el.dataset.state = "done";
      t.reset = window.setTimeout(() => { el.dataset.state = "idle"; }, 450);
    };
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname || url.pathname.startsWith("/api/")) return;
      stop();
      // restart from zero: jump back with no transition, then let the next frame start the creep
      el.dataset.state = "idle";
      void el.offsetWidth;
      el.dataset.state = "loading";
      t.giveUp = window.setTimeout(() => finish.current(), 8000);
    };
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("click", onClick);
      stop();
    };
  }, []);

  useEffect(() => {
    finish.current();
  }, [pathname]);

  return <div ref={bar} aria-hidden="true" className="nav-progress" data-state="idle" />;
}
