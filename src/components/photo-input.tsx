"use client";

import type { ChangeEvent } from "react";

/** File field for the profile photo. A file that is too big is refused here, before anything is uploaded. */
export function PhotoInput({ id, maxBytes, tooBigMessage, className }: { id: string; maxBytes: number; tooBigMessage: string; className: string }) {
  function onChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.setCustomValidity(file && file.size > maxBytes ? tooBigMessage : "");
    if (file && file.size > maxBytes) event.target.reportValidity();
  }
  return <input id={id} name="avatar" type="file" accept="image/jpeg,image/png,image/webp" required onChange={onChange} className={className} />;
}
