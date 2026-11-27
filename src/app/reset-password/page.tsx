import { ActionForm } from "@/components/action-form";
import { updatePassword } from "@/app/actions/auth";
import { AuthShell } from "@/components/auth-shell";
import { label, hint } from "@/components/ui";
import { PasswordInput } from "@/components/password-input";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { RECOVERY_COOKIE } from "@/lib/recovery";
import { getOptionalUser } from "@/lib/session";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.reset };
}

export default async function ResetPasswordPage() {
  // The reset link signs the user in and sets a short-lived cookie for this one step.
  // Without them (an expired link, or just typing the address) say so instead of silently going to the sign-in page.
  const [{ user }, jar] = await Promise.all([getOptionalUser(), cookies()]);
  if (!user || !jar.get(RECOVERY_COOKIE)) redirect("/forgot-password?error=expired");
  const { t } = await getT();
  return (
    <AuthShell title={t.auth.resetTitle} subtitle={t.auth.resetSub}>
      <ActionForm action={updatePassword} submitLabel={t.auth.saveNewPassword} pendingLabel={t.common.saving}>
        <div>
          <label htmlFor="password" className={label}>{t.auth.newPassword}</label>
          <PasswordInput id="password" name="password" minLength={8} autoComplete="new-password" showLabel={t.common.showPassword} strength={t.auth.strength} />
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
