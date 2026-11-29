import { redirect } from "next/navigation";

/** Company settings moved to Companies -> the company -> Settings. */
export default function OldCompanySettingsPage() {
  redirect("/companies");
}
