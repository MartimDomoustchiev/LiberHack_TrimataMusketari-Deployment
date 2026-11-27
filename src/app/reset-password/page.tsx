import { ActionForm } from "@/components/action-form";
import { updatePassword } from "@/app/actions/auth";
import { AuthShell } from "@/components/auth-shell";
import { input, label, hint } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.reset };
}

export default async function ResetPasswordPage() {
  // The reset link signs the user in for this one step.
  await requireUser();
  const { t } = await getT();
  return (
    <AuthShell title={t.auth.resetTitle} subtitle={t.auth.resetSub}>
      <ActionForm action={updatePassword} submitLabel={t.auth.saveNewPassword} pendingLabel={t.common.saving}>
        <div>
          <label htmlFor="password" className={label}>{t.auth.newPassword}</label>
          <input id="password" name="password" type="password" minLength={8} autoComplete="new-password" required className={input} />
          <p className={hint}>{t.auth.passwordHint}</p>
        </div>
        <div>
          <label htmlFor="confirm" className={label}>{t.auth.repeatPassword}</label>
          <input id="confirm" name="confirm" type="password" minLength={8} autoComplete="new-password" required className={input} />
        </div>
      </ActionForm>
    </AuthShell>
  );
}
