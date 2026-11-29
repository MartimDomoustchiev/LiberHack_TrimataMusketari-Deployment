import { Fox } from "@/components/learn/game/fox";
import { TypingDots } from "@/components/learn/game/typing-dots";
import { Skeleton } from "@/components/ui";
import { getT } from "@/lib/i18n/server";

/** A skeleton block with its own rounded shape: the wrapper clips the shimmer (the shared .skeleton rule fixes its own radius). */
function Shape({ className }: { className: string }) {
  return <div className={`overflow-hidden ${className}`}><Skeleton className="size-full" /></div>;
}

/**
 * While the AI writes a new lesson (up to ~20 s): the level's own full-screen frame, drawn in its real shape (the close
 * button, the progress bar, the first card) so nothing moves when the lesson arrives, with the fox waiting.
 */
export default async function LessonLoading() {
  const { t } = await getT();
  return (
    <div data-game-level className="fixed inset-0 z-40 flex flex-col bg-background">
      <div className="mx-auto flex w-full max-w-2xl items-center gap-3 px-4 pb-2 pt-[max(env(safe-area-inset-top),0.75rem)]">
        <Shape className="size-11 shrink-0 rounded-full" />
        <div aria-hidden="true" className="g-bar flex-1"><span className="g-anim-load" style={{ width: "40%" }} /></div>
        <Shape className="size-11 shrink-0 rounded-full" />
      </div>
      <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
        <div className="relative">
          <div aria-hidden="true" className="g-shadow-breathe absolute inset-x-0 bottom-1 mx-auto h-6 w-36 rounded-[50%] bg-accent/15 blur-md" />
          <Fox theme="general" standing size={140} className="g-anim-bob relative" />
        </div>
        <p role="status" className="text-xl font-extrabold text-heading">{t.learn.player.loading} <TypingDots className="ml-1 text-muted" /></p>
        <div aria-hidden="true" className="w-full max-w-md space-y-3 rounded-3xl border-2 border-border bg-surface p-5 shadow-[0_6px_0_0_var(--border)]">
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-3/5" />
        </div>
      </div>
      <div className="shrink-0 border-t-2 border-border bg-surface pb-[max(env(safe-area-inset-bottom),1rem)] pt-4">
        <div className="mx-auto w-full max-w-2xl px-4"><Shape className="h-[3.25rem] w-full rounded-2xl" /></div>
      </div>
    </div>
  );
}
