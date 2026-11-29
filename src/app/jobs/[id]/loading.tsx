import { PageSkeleton } from "@/components/page-skeleton";

/** Shown while the ad's requirements are read (the first visit to an ad without a tech stack asks the model once). */
export default function Loading() {
  return <PageSkeleton shape="detail" />;
}
