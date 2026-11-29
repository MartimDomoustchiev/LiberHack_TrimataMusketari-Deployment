"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { isGamePage } from "@/lib/focus";

/** The site's menu, or on the game pages only the exit button. Both come from the server; this picks one by the address. */
export function FocusChrome({ full, focused }: { full: ReactNode; focused: ReactNode }) {
  const pathname = usePathname();
  return isGamePage(pathname) ? focused : full;
}
