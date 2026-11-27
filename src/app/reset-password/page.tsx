import { ActionForm } from "@/components/action-form";
import { updatePassword } from "@/app/actions/auth";
import { AuthShell } from "@/components/auth-shell";
import { input, label, hint } from "@/components/ui";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Set a new password" };

export default async function ResetPasswordPage() {
  // The reset link signs the user in for this one step.
  await requireUser();
  return (
    <AuthShell title="Set a new password" subtitle="Choose a password you haven't used here before.">
      <ActionForm action={updatePassword} submitLabel="Save new password" pendingLabel="Saving…">
        <div>
          <label htmlFor="password" className={label}>New password</label>
          <input id="password" name="password" type="password" minLength={8} autoComplete="new-password" required className={input} />
          <p className={hint}>At least 8 characters.</p>
        </div>
        <div>
          <label htmlFor="confirm" className={label}>Repeat new password</label>
          <input id="confirm" name="confirm" type="password" minLength={8} autoComplete="new-password" required className={input} />
        </div>
      </ActionForm>
    </AuthShell>
  );
}
