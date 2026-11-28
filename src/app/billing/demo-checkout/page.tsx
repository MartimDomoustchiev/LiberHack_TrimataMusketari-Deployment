import { redirect } from "next/navigation";

/** There is no paid plan any more: everything is free. */
export default function DemoCheckoutPage() {
  redirect("/dashboard");
}
