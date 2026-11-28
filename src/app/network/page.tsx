import { redirect } from "next/navigation";

/** The network was removed (messages are only about job listings). Old links land on the dashboard. */
export default function NetworkPage() {
  redirect("/dashboard");
}
