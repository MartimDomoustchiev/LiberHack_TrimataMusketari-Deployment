import { redirect } from "next/navigation";

/** There is no paid plan any more: everything is free. Old links land on the dashboard. */
export default function BillingPage() {
  redirect("/dashboard");
}
