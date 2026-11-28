import { redirect } from "next/navigation";

/** The old "My listings" tab: listings now live in "My company". */
export default function ListingsPage() {
  redirect("/company");
}
