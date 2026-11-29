"use client";

import { useEffect, useRef, type ElementType, type ReactNode } from "react";

/**
 * A block that rises into view when it scrolls onto the screen (once). `delay` (0, 1, 2...) staggers siblings by 60ms.
 * Without script it is simply visible (see .reveal in globals.css), and under reduced motion it shows at once.
 */
export function Reveal({ children, delay = 0, as: Tag = "div", className = "" }: {
  children: ReactNode;
  delay?: number;
  as?: ElementType;
  className?: string;
}) {
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      node.dataset.in = "true";
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            (entry.target as HTMLElement).dataset.in = "true";
            observer.unobserve(entry.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <Tag ref={ref} className={`reveal ${className}`} style={{ "--i": delay } as React.CSSProperties}>
      {children}
    </Tag>
  );
}
