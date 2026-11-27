"use client";

import { useEffect } from "react";

/** Removes a one-time ?notice=… from the address bar, so reloading or sharing the page doesn't show it again. */
export function ClearNotice({ param = "notice" }: { param?: string }) {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(param)) return;
    url.searchParams.delete(param);
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, [param]);
  return null;
}
