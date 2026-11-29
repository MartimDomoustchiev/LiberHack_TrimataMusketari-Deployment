"use client";

import { useRef, useState } from "react";
import { FileText, Upload } from "lucide-react";
import { input as inputClass } from "@/components/ui";
import "@/styles/career.css";

const FILE_BUTTON = "file:mr-3 file:rounded-full file:border-0 file:bg-brand-soft file:px-3 file:py-1 file:text-xs file:font-bold file:text-flame-ink";

function size(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * The real file input, inside a drop zone: dragging a file over the zone lights it up, dropping puts the file in the input
 * (so the form sends it like any other), and the chosen file shows as a chip that pops in. The input is still the control
 * for keyboards and screen readers. `onPick` runs for a chosen or dropped file (the caller can check its size there).
 */
export function FileDrop({ id, name, accept, required = false, describedBy, ariaLabel, autoFocus = false, onPick }: {
  id?: string;
  name: string;
  accept?: string;
  required?: boolean;
  describedBy?: string;
  ariaLabel?: string;
  autoFocus?: boolean;
  onPick?: (input: HTMLInputElement) => void;
}) {
  const own = useRef<HTMLInputElement | null>(null);
  const [over, setOver] = useState(false);
  const [file, setFile] = useState<{ name: string; bytes: number } | null>(null);
  // dragenter/dragleave also fire for every child the pointer crosses: count them so the highlight does not flicker
  const depth = useRef(0);

  function picked(node: HTMLInputElement) {
    const first = node.files?.[0];
    setFile(first ? { name: first.name, bytes: first.size } : null);
    onPick?.(node);
  }

  return (
    <div
      className="cr-drop p-3 sm:p-4"
      data-over={over}
      onDragEnter={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        depth.current += 1;
        setOver(true);
      }}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) event.preventDefault();
      }}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setOver(false);
      }}
      onDrop={(event) => {
        depth.current = 0;
        setOver(false);
        const node = own.current;
        if (!node || event.dataTransfer.files.length === 0) return;
        event.preventDefault();
        node.files = event.dataTransfer.files;
        picked(node);
      }}
    >
      <div className="flex items-center gap-3">
        <span className="cr-drop-icon inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand" aria-hidden="true">
          <Upload size={18} />
        </span>
        <input
          ref={own}
          id={id}
          name={name}
          type="file"
          accept={accept}
          required={required}
          aria-label={ariaLabel}
          aria-describedby={describedBy}
          autoFocus={autoFocus}
          onChange={(event) => picked(event.currentTarget)}
          className={`${inputClass} min-w-0 flex-1 ${FILE_BUTTON}`}
        />
      </div>
      {file && (
        <p key={file.name} className="tick-pop mt-3 inline-flex max-w-full items-center gap-2 rounded-full bg-brand-soft px-3 py-1.5 text-xs font-bold text-flame-ink">
          <FileText size={14} className="shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-all">{file.name}</span>
          <span className="shrink-0 font-semibold opacity-80">{size(file.bytes)}</span>
        </p>
      )}
    </div>
  );
}
