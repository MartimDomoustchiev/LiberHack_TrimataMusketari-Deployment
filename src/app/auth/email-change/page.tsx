import { MailCheck } from "lucide-react";
import { AuthShell } from "@/components/auth-shell";
import { SubmitButton } from "@/components/action-form";
import { btn } from "@/components/ui";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.auth.confirmTitle, robots: { index: false } };
}

/**
 * Landing page of the "confirm your new email" link. The button posts to /auth/email-change/apply:
 * applying the change only on POST means link scanners in email services (which open links with GET)
 * can't use the link up.
 */
export default async function EmailChangePage({ searchParams }: PageProps<"/auth/email-change">) {
  const [sp, { t }] = await Promise.all([searchParams, getT()]);
  const token = typeof sp.token === "string" ? sp.token : "";
  if (!token) {
    return (
      <AuthShell title={t.auth.confirmTitle} subtitle="">
        <p role="alert" className="fm fm-error rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{t.auth.verifyFailed}</p>
      </AuthShell>
    );
  }
  return (
    <AuthShell title={t.auth.confirmTitle} subtitle={t.settings.emailConfirmSub}>
      <form method="post" action="/auth/email-change/apply" className="space-y-4">
        <input type="hidden" name="token" value={token} />
        <SubmitButton className={`${btn} w-full py-3 text-base`} pendingLabel={t.common.loading}>
          <MailCheck size={18} aria-hidden="true" /> {t.settings.emailConfirmButton}
        </SubmitButton>
      </form>
    </AuthShell>
  );
}
