import { ActionForm } from "@/components/action-form";
import { updatePassword } from "@/app/actions/auth";
import { AuthShell } from "@/components/auth-shell";
import { label, hint } from "@/components/ui";
import { PasswordInput } from "@/components/password-input";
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
          <PasswordInput id="password" name="password" minLength={8} autoComplete="new-password" showLabel={t.common.showPassword} />
          <p className={hint}>{t.auth.passwordHint}</p>
        </div>
        <div>
          <label htmlFor="confirm" className={label}>{t.auth.repeatPassword}</label>
          <PasswordInput id="confirm" name="confirm" minLength={8} autoComplete="new-password" showLabel={t.common.showPassword} />
        </div>
      </ActionForm>
    </AuthShell>
  );
}
