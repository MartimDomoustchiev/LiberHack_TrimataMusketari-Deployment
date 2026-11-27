"use client"; // Error boundaries must be Client Components

import { useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { IconTile, btn, btnGhost } from "@/components/ui";
import { DICTS, type Lang } from "@/lib/i18n/dictionaries";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  // The page language is on <html lang>. The server snapshot is Bulgarian, the default.
  const lang = useSyncExternalStore(
    () => () => {},
    (): Lang => (document.documentElement.lang === "en" ? "en" : "bg"),
    (): Lang => "bg",
  );
  useEffect(() => {
    console.error(error);
  }, [error]);
  const t = DICTS[lang];

  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
      <IconTile icon={TriangleAlert} tone="flame" size="lg" />
      <h1 className="mt-6 text-3xl font-bold">{t.error.title}</h1>
      <p className="mt-2 text-muted">{t.error.body}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={() => retry()} className={btn}>
          <RotateCcw size={16} aria-hidden="true" /> {t.common.tryAgain}
        </button>
        <Link href="/dashboard" className={btnGhost}>
          {t.error.home}
        </Link>
      </div>
    </div>
  );
}
