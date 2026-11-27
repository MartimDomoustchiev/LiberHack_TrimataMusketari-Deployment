"use client";

import { Printer } from "lucide-react";
import { btn } from "@/components/ui";

export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={btn}>
      <Printer size={16} aria-hidden="true" /> {label}
    </button>
  );
}
