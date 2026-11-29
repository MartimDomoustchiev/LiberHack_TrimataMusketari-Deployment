"use client";

import { Printer } from "lucide-react";
import { btn } from "@/components/ui";
import "@/styles/career.css";

export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={`${btn} cr-3d cr-print`}>
      <span className="cr-print-icon"><Printer size={16} aria-hidden="true" /></span> {label}
    </button>
  );
}
