import { ActionForm } from "@/components/action-form";
import { resendVerification } from "@/app/actions/auth";
import { Card } from "@/components/ui";

export const metadata = { title: "Check your email" };

export default async function CheckEmailPage({ searchParams }: PageProps<"/auth/check-email">) {
  const sp = await searchParams;
  const email = typeof sp.email === "string" ? sp.email : "";
  return (
    <div className="mx-auto max-w-md">
      <Card className="space-y-4 text-center">
        <h1 className="text-2xl font-bold">Check your email</h1>
        <p className="text-muted">
          We sent a verification link{email ? <> to <strong className="text-foreground">{email}</strong></> : ""}. Click it to
          activate your account, then sign in.
        </p>
        <ActionForm action={resendVerification} submitLabel="Send the email again" pendingLabel="Sending…">
          <input type="hidden" name="email" value={email} />
        </ActionForm>
      </Card>
    </div>
  );
}
