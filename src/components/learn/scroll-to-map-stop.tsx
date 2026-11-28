"use client";

import { useEffect } from "react";

export function ScrollToMapStop({ id }: { id: string }) {
  useEffect(() => {
    if (window.location.hash) return;
    const frame = requestAnimationFrame(() => {
      const stop = document.getElementById(id);
      if (!stop) return;
      const { top, bottom } = stop.getBoundingClientRect();
      if (top >= 160 && bottom <= window.innerHeight - 64) return;
      stop.scrollIntoView({ block: "center", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [id]);

  return null;
}
