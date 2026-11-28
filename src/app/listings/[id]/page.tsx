import { redirect } from "next/navigation";

/** The old applicants page: candidates now write to the company from the listing, the conversations are in Messages. */
export default function ListingPage() {
  redirect("/messages");
}
