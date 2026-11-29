import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/**
 * On the game pages the only site control: a small button that floats over the game, bottom left. It takes no room in the
 * page, so the game's background shows and its content sits where it would without the menu. It grows in from its corner
 * and the arrow leans out on hover. Server component.
 */
export function FocusExit({ label, href }: { label: string; href: string }) {
  return (
    <div className="focus-exit no-print fixed bottom-4 left-4 z-30">
      <Link href={href} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-surface/90 px-4 text-sm font-bold text-heading shadow-card backdrop-blur transition hover:bg-surface active:scale-95">
        <ArrowLeft size={16} aria-hidden="true" /> {label}
      </Link>
    </div>
  );
}
