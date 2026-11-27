import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { requestPasswordReset } from "@/app/actions/auth";
import { AuthShell } from "@/components/auth-shell";
import { input, label } from "@/components/ui";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.forgot };
}

export default async function ForgotPasswordPage() {
  const { t } = await getT();
  return (
    <AuthShell title={t.auth.forgotTitle} subtitle={t.auth.forgotSub}>
      <ActionForm action={requestPasswordReset} submitLabel={t.auth.sendReset} pendingLabel={t.common.sending}>
        <div>
          <label htmlFor="email" className={label}>{t.common.email}</label>
          <input id="email" name="email" type="email" autoComplete="email" required className={input} />
        </div>
      </ActionForm>
      <p className="mt-6 text-sm text-muted">
        {t.auth.remembered}{" "}
        <Link href="/login" className="font-bold text-brand">
          {t.common.signIn}
        </Link>
      </p>
    </AuthShell>
  );
}
