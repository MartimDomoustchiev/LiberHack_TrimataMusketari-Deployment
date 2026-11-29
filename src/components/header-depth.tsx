"use client";

import { useEffect, useRef } from "react";

/**
 * Put it inside the sticky <header>: once the page has scrolled a few pixels the header gets `data-scrolled`, which fades in
 * a soft shadow (see .site-header in src/styles/chrome.css). One passive scroll listener, throttled to a frame.
 */
export function HeaderDepth() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const header = ref.current?.closest("header");
    if (!header) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      header.toggleAttribute("data-scrolled", window.scrollY > 4);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
      header.removeAttribute("data-scrolled");
    };
  }, []);
  return <span ref={ref} hidden />;
}
