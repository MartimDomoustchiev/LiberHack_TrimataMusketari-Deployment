import { redirect } from "next/navigation";

/** Applicants moved to the company's conversations (Companies -> Messages). */
export default function ListingApplicantsPage() {
  redirect("/companies");
}
