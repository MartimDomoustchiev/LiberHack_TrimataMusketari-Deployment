import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { signUp } from "@/app/actions/auth";
import { AuthShell } from "@/components/auth-shell";
import { PasswordInput } from "@/components/password-input";
import { input, label, hint } from "@/components/ui";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.signUp };
}

export default async function SignupPage() {
  const { t } = await getT();
  return (
    <AuthShell title={t.auth.signupTitle} subtitle={t.auth.signupSub}>
      <ActionForm action={signUp} submitLabel={t.auth.create} pendingLabel={t.auth.creating}>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="first_name" className={label}>{t.common.firstName}</label>
            <input id="first_name" name="first_name" autoComplete="given-name" required minLength={2} maxLength={40} className={input} />
          </div>
          <div>
            <label htmlFor="middle_name" className={label}>{t.common.middleName}</label>
            <input id="middle_name" name="middle_name" autoComplete="additional-name" maxLength={40} className={input} />
          </div>
          <div>
            <label htmlFor="last_name" className={label}>{t.common.lastName}</label>
            <input id="last_name" name="last_name" autoComplete="family-name" required minLength={2} maxLength={40} className={input} />
          </div>
        </div>
        <div>
          <label htmlFor="email" className={label}>{t.common.email}</label>
          <input id="email" name="email" type="email" autoComplete="email" required className={input} />
        </div>
        <div>
          <label htmlFor="password" className={label}>{t.common.password}</label>
          <PasswordInput id="password" name="password" minLength={8} autoComplete="new-password" showLabel={t.common.showPassword} strength={t.auth.strength} />
          <p className={hint}>{t.auth.passwordHint}</p>
        </div>
      </ActionForm>
      <p className="mt-4 text-xs leading-relaxed text-muted">
        {t.auth.legalPrefix}{" "}
        <Link href="/terms" className="font-bold text-brand">
          {t.auth.termsLink}
        </Link>{" "}
        {t.auth.legalAnd}{" "}
        <Link href="/privacy" className="font-bold text-brand">
          {t.auth.privacyLink}
        </Link>
        .
      </p>
      <p className="mt-6 text-sm text-muted">
        {t.auth.haveAccount}{" "}
        <Link href="/login" className="font-bold text-brand">
          {t.common.signIn}
        </Link>
      </p>
    </AuthShell>
  );
}
