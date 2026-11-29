import { redirect } from "next/navigation";

/** Listings are posted for a company now: pick the company first (website: /companies/[id]/listings/new). */
export default function NewListingPage() {
  redirect("/companies");
}
