import { redirect } from "next/navigation";

/** Listings are edited from their company (website: /companies/[id]/listings/[listingId]/edit). */
export default function EditListingPage() {
  redirect("/companies");
}
