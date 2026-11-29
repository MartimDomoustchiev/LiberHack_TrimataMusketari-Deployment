import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { signIn } from "@/app/actions/auth";
import { AuthShell } from "@/components/auth-shell";
import { PasswordInput } from "@/components/password-input";
import { input, label, textLink } from "@/components/ui";
import { getT } from "@/lib/i18n/server";
import { safeNext } from "@/lib/safe-next";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.signIn };
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const [sp, { t }] = await Promise.all([searchParams, getT()]);
  return (
    <AuthShell title={t.auth.welcome} subtitle={t.auth.welcomeSub}>
      {sp.verify === "failed" && (
        <p role="alert" className="fm fm-error mb-4 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
          {t.auth.verifyFailed}
        </p>
      )}
      <ActionForm action={signIn} submitLabel={t.common.signIn} pendingLabel={t.common.signingIn}>
        <input type="hidden" name="next" value={safeNext(typeof sp.next === "string" ? sp.next : null)} />
        <div>
          <label htmlFor="email" className={label}>{t.common.email}</label>
          <input id="email" name="email" type="email" autoComplete="email" required className={input} />
        </div>
        <div>
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <label htmlFor="password" className={label}>{t.common.password}</label>
            <Link href="/forgot-password" className={`${textLink} text-xs font-bold text-brand hover:underline`}>
              {t.auth.forgot}
            </Link>
          </div>
          <PasswordInput id="password" name="password" autoComplete="current-password" showLabel={t.common.showPassword} />
        </div>
      </ActionForm>
      <p className="mt-6 text-sm text-muted">
        {t.auth.newHere}{" "}
        <Link href="/signup" className="font-bold text-brand">
          {t.auth.createAccount}
        </Link>
      </p>
    </AuthShell>
  );
}
