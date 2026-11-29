import { Skeleton } from "@/components/ui";

/**
 * The shape of a list section that is still loading (a heading and a few rows, the size of the real rows), so the page
 * shows something at once and the section drops into space that is already there. Decorative: the real section has its own headings.
 */
export function SectionSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-hidden="true" className="fade-in space-y-3">
      <Skeleton className="h-7 w-56" />
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-[4.5rem] w-full rounded-2xl" />
      ))}
    </div>
  );
}
