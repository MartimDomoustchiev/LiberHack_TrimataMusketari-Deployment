"use client"; // Error boundaries must be Client Components

import { useEffect } from "react";
import Link from "next/link";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { IconTile, btn, btnGhost } from "@/components/ui";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
      <IconTile icon={TriangleAlert} tone="flame" size="lg" />
      <h1 className="mt-6 text-3xl font-bold">Something went wrong</h1>
      <p className="mt-2 text-muted">Sorry about that. Try again, and if it keeps happening, go back home.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={() => retry()} className={btn}>
          <RotateCcw size={16} aria-hidden="true" /> Try again
        </button>
        <Link href="/dashboard" className={btnGhost}>
          Go home
        </Link>
      </div>
    </div>
  );
}
