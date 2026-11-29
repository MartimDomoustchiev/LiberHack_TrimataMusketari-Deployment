import { redirect } from "next/navigation";

/** The single-company page moved to Companies (several companies per person). */
export default function OldCompanyPage() {
  redirect("/companies");
}
