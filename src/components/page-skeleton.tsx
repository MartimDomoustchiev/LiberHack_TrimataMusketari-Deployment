import { getT } from "@/lib/i18n/server";

/** Shown while a page's data loads: a soft skeleton instead of a frozen screen. */
export async function PageSkeleton() {
  const { t } = await getT();
  return (
    <div className="animate-pulse space-y-6" role="status" aria-busy="true">
      <div className="flex items-center gap-4">
        <div className="h-14 w-14 rounded-2xl bg-sand-soft" />
        <div className="space-y-2">
          <div className="h-7 w-56 max-w-[60vw] rounded-full bg-sand-soft" />
          <div className="h-4 w-80 max-w-[70vw] rounded-full bg-border/60" />
        </div>
      </div>
      <div className="h-40 rounded-[2rem] bg-surface shadow-card" />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="h-24 rounded-3xl bg-surface shadow-card" />
        <div className="h-24 rounded-3xl bg-surface shadow-card" />
        <div className="h-24 rounded-3xl bg-surface shadow-card" />
      </div>
      <span className="sr-only">{t.common.loading}</span>
    </div>
  );
}
