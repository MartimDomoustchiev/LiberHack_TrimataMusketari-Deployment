import { getT } from "@/lib/i18n/server";
import { Card, Skeleton } from "@/components/ui";

/** Which page's shape to draw: each loading.tsx picks the one that matches its real page, so nothing moves when content arrives. */
export type SkeletonShape = "page" | "hello" | "form" | "list" | "split" | "stack" | "detail" | "map";

/** The title row every page starts with: icon tile, heading, subtitle (sizes of PageHeader). */
function TitleRow() {
  return (
    <div className="flex items-start gap-3 sm:gap-4">
      <Skeleton className="size-11 shrink-0 rounded-2xl sm:size-14" />
      <div className="space-y-2.5 pt-1">
        <Skeleton className="h-8 w-56 max-w-[60vw] rounded-full sm:h-9" />
        <Skeleton className="h-4 w-80 max-w-[70vw] rounded-full" />
      </div>
    </div>
  );
}

/** A card with a heading line, some text lines and optionally chips and a button: a list item. */
function ItemCard({ lines = 2, chips = false }: { lines?: number; chips?: boolean }) {
  return (
    <Card className="space-y-3">
      <Skeleton className="h-5 w-2/5 rounded-full" />
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={`h-3.5 rounded-full ${i === lines - 1 ? "w-3/5" : "w-full"}`} />
      ))}
      {chips && (
        <div className="flex gap-2 pt-1">
          <Skeleton className="h-6 w-16 rounded-full" />
          <Skeleton className="h-6 w-20 rounded-full" />
          <Skeleton className="h-6 w-14 rounded-full" />
        </div>
      )}
    </Card>
  );
}

function Field() {
  return (
    <div className="space-y-2">
      <Skeleton className="h-3.5 w-24 rounded-full" />
      <Skeleton className="h-11 w-full rounded-xl" />
    </div>
  );
}

function Shape({ shape }: { shape: SkeletonShape }) {
  switch (shape) {
    case "hello":
      return (
        <div className="flex items-center gap-4">
          <Skeleton className="size-14 shrink-0 rounded-full" />
          <div className="space-y-2.5">
            <Skeleton className="h-8 w-72 max-w-[65vw] rounded-full sm:h-10" />
            <Skeleton className="h-4 w-48 max-w-[50vw] rounded-full" />
          </div>
        </div>
      );
    case "form":
      return (
        <div className="mx-auto max-w-xl space-y-6">
          <TitleRow />
          {[0, 1, 2].map((n) => (
            <Card key={n} className="space-y-4">
              <Skeleton className="h-5 w-32 rounded-full" />
              <Field />
              <Field />
              {n === 0 && <div className="flex items-center gap-3"><Skeleton className="size-14 rounded-full" /><Skeleton className="h-10 w-32 rounded-full" /></div>}
            </Card>
          ))}
        </div>
      );
    case "list":
      return (
        <div className="space-y-6">
          <TitleRow />
          <Card className="space-y-4">
            <Skeleton className="h-12 w-full rounded-xl" />
            <div className="grid gap-4 sm:grid-cols-3">
              <Skeleton className="h-11 rounded-xl" />
              <Skeleton className="h-11 rounded-xl" />
              <Skeleton className="h-11 rounded-xl" />
            </div>
          </Card>
          <div className="space-y-3">
            {[0, 1, 2, 3].map((n) => <ItemCard key={n} chips />)}
          </div>
        </div>
      );
    case "split":
      return (
        <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
          <Card className="space-y-4 self-start">
            <Skeleton className="h-6 w-40 rounded-full" />
            <Field />
            <div className="grid gap-4 sm:grid-cols-2"><Field /><Field /></div>
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-11 w-36 rounded-full" />
          </Card>
          <div className="space-y-3">
            <Skeleton className="h-6 w-48 rounded-full" />
            {[0, 1, 2].map((n) => <ItemCard key={n} chips />)}
          </div>
        </div>
      );
    case "stack":
      return (
        <div className="space-y-6">
          <TitleRow />
          {[0, 1, 2].map((n) => (
            <Card key={n} className="space-y-3">
              <Skeleton className="h-6 w-1/3 rounded-full" />
              <Skeleton className="h-3.5 w-full rounded-full" />
              <Skeleton className="h-3.5 w-4/5 rounded-full" />
              <Skeleton className="h-11 w-40 rounded-full" />
            </Card>
          ))}
        </div>
      );
    case "detail":
      return (
        <div className="mx-auto max-w-3xl space-y-5">
          <Skeleton className="h-4 w-24 rounded-full" />
          <div className="space-y-3">
            <Skeleton className="h-9 w-3/4 rounded-full" />
            <Skeleton className="h-4 w-1/2 rounded-full" />
            <div className="flex gap-2 pt-1">
              <Skeleton className="h-7 w-20 rounded-full" />
              <Skeleton className="h-7 w-24 rounded-full" />
              <Skeleton className="h-7 w-16 rounded-full" />
            </div>
          </div>
          <Card className="space-y-3">
            <Skeleton className="h-5 w-40 rounded-full" />
            <Skeleton className="h-3.5 w-full rounded-full" />
            <Skeleton className="h-3.5 w-full rounded-full" />
            <Skeleton className="h-3.5 w-2/3 rounded-full" />
          </Card>
          <div className="flex gap-3">
            <Skeleton className="h-11 w-44 rounded-full" />
            <Skeleton className="h-11 w-32 rounded-full" />
          </div>
        </div>
      );
    case "map":
      return (
        <div className="mx-auto flex max-w-md flex-col items-center gap-5 pt-4">
          <Skeleton className="h-8 w-56 rounded-full" />
          {[0, 1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className={`size-16 rounded-full ${n % 4 === 1 ? "-translate-x-10" : n % 4 === 3 ? "translate-x-10" : ""}`} />
          ))}
        </div>
      );
    default:
      return (
        <div className="space-y-6">
          <TitleRow />
          <Skeleton className="h-40 w-full rounded-[2rem]" />
          <div className="grid gap-4 sm:grid-cols-3">
            <Skeleton className="h-24 rounded-3xl" />
            <Skeleton className="h-24 rounded-3xl" />
            <Skeleton className="h-24 rounded-3xl" />
          </div>
        </div>
      );
  }
}

/**
 * Shown while a page's data loads: the page's own shape in shimmering blocks (not a spinner), drawn at the real sizes. It waits
 * 120ms before it fades in (.skeleton-wait), so a page that is quick never flashes it.
 */
export async function PageSkeleton({ shape = "page" }: { shape?: SkeletonShape }) {
  const { t } = await getT();
  return (
    <div className="skeleton-wait" role="status" aria-busy="true">
      <Shape shape={shape} />
      <span className="sr-only">{t.common.loading}</span>
    </div>
  );
}
