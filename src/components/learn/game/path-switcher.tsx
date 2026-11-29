"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { activatePath } from "@/app/actions/path";

export type PathChoice = { id: string; dream: string; active: boolean };

/**
 * The person's paths in the player's bar: choosing one makes it the active path (the path page, Work and the dashboard
 * show it). Shown only when there is more than one path.
 */
export function PathSwitcher({ label, paths }: { label: string; paths: PathChoice[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const active = paths.find((p) => p.active)?.id ?? "";
  return (
    <label className="ml-auto flex min-w-0 items-center">
      <span className="sr-only">{label}</span>
      <select
        aria-label={label}
        value={active}
        disabled={pending}
        onChange={(event) => {
          const id = event.target.value;
          start(async () => {
            await activatePath(id);
            router.refresh();
          });
        }}
        className="max-w-44 min-h-11 truncate rounded-xl border border-border bg-surface px-2 text-sm font-bold text-heading disabled:opacity-60 sm:max-w-56"
      >
        {paths.map((p) => (
          <option key={p.id} value={p.id}>{p.dream}</option>
        ))}
      </select>
    </label>
  );
}
