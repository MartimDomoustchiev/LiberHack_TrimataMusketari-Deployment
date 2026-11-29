import { redirect } from "next/navigation";

/** Listings are in their company now (Companies). */
export default function ListingsPage() {
  redirect("/companies");
}
