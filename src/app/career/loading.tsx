import { PageSkeleton } from "@/components/page-skeleton";

// A link prefetch stops at this boundary, so it never runs the page's AI call, quota check or database writes.
export default function Loading() {
  return <PageSkeleton shape="stack" />;
}
