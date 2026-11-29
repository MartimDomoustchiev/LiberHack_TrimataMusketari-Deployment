import { Skeleton } from "@/components/ui";
import { getT } from "@/lib/i18n/server";

/** A skeleton block with its own rounded shape: the wrapper clips the shimmer (the shared .skeleton rule fixes its own radius). */
function Shape({ className, style }: { className: string; style?: React.CSSProperties }) {
  return <div className={`overflow-hidden ${className}`} style={style}><Skeleton className="size-full" /></div>;
}

/** The path map's own shape while it loads: the player's bar, the fox and title, and a stage with its levels along the trail. */
export default async function PathLoading() {
  const { t } = await getT();
  const nodes = [0.5, 0.3, 0.6, 0.38, 0.55];
  return (
    <div className="-mx-4 sm:mx-0" role="status" aria-busy="true">
      <div className="px-4 pb-3 pt-3 sm:px-0">
        <Shape className="mx-auto h-14 max-w-2xl rounded-2xl" />
      </div>
      <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 pb-4 sm:px-0">
        <Shape className="size-16 shrink-0 rounded-full" />
        <div className="space-y-2">
          <Shape className="h-7 w-52 max-w-[60vw] rounded-full" />
          <Shape className="h-4 w-72 max-w-[70vw] rounded-full" />
        </div>
      </div>
      <div className="relative h-[34rem] overflow-hidden bg-surface-2 sm:rounded-[2rem]">
        <div className="absolute inset-0"><Skeleton className="size-full rounded-none" /></div>
        <Shape className="absolute inset-x-4 top-5 mx-auto h-24 max-w-md rounded-2xl bg-surface/80" />
        <div className="absolute inset-y-0 left-1/2 w-full max-w-[26rem] -translate-x-1/2">
          {nodes.map((x, i) => (
            <span key={i} aria-hidden="true" className="absolute size-[4.5rem] -translate-x-1/2 rounded-full bg-surface shadow-[0_6px_0_0_var(--border)]" style={{ left: `${x * 100}%`, top: 170 + i * 112 }} />
          ))}
        </div>
      </div>
      <span className="sr-only">{t.common.loading}</span>
    </div>
  );
}
