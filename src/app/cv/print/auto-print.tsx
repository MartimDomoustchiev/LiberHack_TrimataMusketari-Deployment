"use client";

import { useEffect } from "react";

/** Open the browser print dialog once the print document has loaded. */
export function AutoPrint() {
  useEffect(() => {
    let timer: number | undefined;
    const print = () => {
      timer = window.setTimeout(() => window.print(), 0);
    };

    if (document.readyState === "complete") print();
    else window.addEventListener("load", print, { once: true });

    return () => {
      window.removeEventListener("load", print);
      window.clearTimeout(timer);
    };
  }, []);
  return null;
}
