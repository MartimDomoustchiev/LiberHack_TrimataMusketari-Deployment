import { redirect } from "next/navigation";

/** Everything is free, so there are no plans to compare: the employers page says so. */
export default function PricingPage() {
  redirect("/employers");
}
