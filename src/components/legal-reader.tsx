"use client";

import { useEffect, useRef, useState } from "react";
import "@/styles/marketing.css";

/**
 * Reading aids for a long page: a thin bar across the top that fills as you read (transform: scaleX, driven straight by
 * the scroll position, no easing) and a table of contents whose active item follows the scroll. The links are plain
 * anchors, so they work without script; the active marker only changes opacity and transform.
 */
export function LegalReader({ articleId, label, items }: { articleId: string; label: string; items: { id: string; label: string }[] }) {
  const bar = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    let frame = 0;
    function update() {
      frame = 0;
      const article = document.getElementById(articleId);
      if (!article) return;
      const rect = article.getBoundingClientRect();
      const span = rect.height - window.innerHeight;
      const done = span > 0 ? Math.min(1, Math.max(0, -rect.top / span)) : rect.bottom <= window.innerHeight ? 1 : 0;
      if (bar.current) bar.current.style.transform = `scaleX(${done})`;
      // the last section whose top has passed just under the sticky header; the very end of the page counts as the last one
      let now = -1;
      items.forEach((item, i) => {
        const el = document.getElementById(item.id);
        if (el && el.getBoundingClientRect().top <= 140) now = i;
      });
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) now = items.length - 1;
      setActive((prev) => (prev === now ? prev : now));
    }
    function onScroll() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [articleId, items]);

  return (
    <>
      <div ref={bar} aria-hidden="true" className="lg-bar no-print" />
      <nav aria-label={label} className="no-print sticky top-24 hidden max-h-[calc(100vh-8rem)] self-start overflow-y-auto lg:block">
        <ul className="lg-toc border-l border-border text-sm text-muted">
          {items.map((item, i) => (
            <li key={item.id}>
              <a href={`#${item.id}`} aria-current={i === active ? "location" : undefined} className="hover:text-heading">
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
