import { MailCheck } from "lucide-react";
import { AuthShell } from "@/components/auth-shell";
import { SubmitButton } from "@/components/action-form";
import { btn } from "@/components/ui";
import { safeNext } from "@/lib/safe-next";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.auth.confirmTitle, robots: { index: false } };
}

/** Landing page of email links. The button posts to /auth/verify (see there for why). */
export default async function ConfirmPage({ searchParams }: PageProps<"/auth/confirm">) {
  const [sp, { t }] = await Promise.all([searchParams, getT()]);
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const type = get("type");
  const next = safeNext(get("next"));
  const action = type === "recovery" ? t.auth.confirmAction.reset : type === "magiclink" ? t.auth.confirmAction.signin : t.auth.confirmAction.signup;

  if (!get("token_hash") || !type) {
    return (
      <AuthShell title={t.auth.confirmTitle} subtitle="">
        <p role="alert" className="fm fm-error rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{t.auth.verifyFailed}</p>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={t.auth.confirmTitle} subtitle={t.auth.confirmSub}>
      <form method="post" action="/auth/verify" className="space-y-4">
        <input type="hidden" name="token_hash" value={get("token_hash")} />
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="next" value={next} />
        <SubmitButton className={`${btn} w-full py-3 text-base`} pendingLabel={t.common.loading}>
          <MailCheck size={18} aria-hidden="true" /> {action}
        </SubmitButton>
      </form>
    </AuthShell>
  );
}
