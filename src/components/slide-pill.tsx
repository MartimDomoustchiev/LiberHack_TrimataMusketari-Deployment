"use client";

import { useEffect, useRef } from "react";

/**
 * The sliding active pill behind a row of tabs (see .slide-pill in src/styles/chrome.css).
 * `useSlidePill(key)` goes on the row's element (give it the class `slide-nav`); it finds the link with aria-current="page"
 * (or the element marked data-pill-target inside it), measures it, and hands the pill its place as CSS variables. The pill
 * moves with transforms only. `key` changes when the active tab changes. Measuring waits for ResizeObserver, so a font that
 * loads late or a window that resizes keeps the pill under the right tab. Under reduced motion CSS makes the move instant.
 */
export function useSlidePill<T extends HTMLElement>(key: string | undefined) {
  const ref = useRef<T>(null);
  const previous = useRef<string | undefined>(undefined);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;

    const place = () => {
      const active = root.querySelector<HTMLElement>('[aria-current="page"]');
      const target = active?.querySelector<HTMLElement>("[data-pill-target]") ?? active;
      const box = target?.getBoundingClientRect();
      if (!target || !box || box.width === 0) {
        root.removeAttribute("data-pill");
        return;
      }
      const base = root.getBoundingClientRect();
      const x = box.left - base.left + root.scrollLeft;
      root.style.setProperty("--pill-x", String(Math.round(x * 100) / 100));
      root.style.setProperty("--pill-y", String(Math.round((box.top - base.top + root.scrollTop) * 100) / 100));
      root.style.setProperty("--pill-w", String(Math.round(box.width * 100) / 100));
      root.style.setProperty("--pill-h", String(Math.round(box.height * 100) / 100));
      root.setAttribute("data-pill", "on");
      // a row that scrolls sideways (the section tabs on a phone) brings the open tab to the middle
      if (root.scrollWidth > root.clientWidth + 1) {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        root.scrollTo({ left: x - (root.clientWidth - box.width) / 2, behavior: reduce || !root.hasAttribute("data-ready") ? "auto" : "smooth" });
      }
    };

    // the icon pop (data-moved) only plays for a tab change after the first placement, never on page load
    if (root.hasAttribute("data-ready") && previous.current !== key) root.setAttribute("data-moved", "");
    previous.current = key;
    place();

    let frame = 0;
    if (!root.hasAttribute("data-ready")) {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => root.setAttribute("data-ready", ""));
      });
    }
    const observer = new ResizeObserver(place);
    observer.observe(root);
    root.querySelectorAll("a").forEach((link) => observer.observe(link));
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [key]);

  return ref;
}

/** The pill itself: put it first inside the element that has the `slide-nav` class. */
export function SlidePill() {
  return (
    <span aria-hidden="true" className="slide-pill">
      <i />
      <i />
      <i />
    </span>
  );
}
