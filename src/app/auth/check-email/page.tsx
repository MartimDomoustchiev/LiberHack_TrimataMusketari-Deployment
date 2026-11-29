import { MailCheck } from "lucide-react";
import { ActionForm } from "@/components/action-form";
import { resendVerification } from "@/app/actions/auth";
import { Card, IconTile } from "@/components/ui";
import "@/styles/auth.css";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.checkEmail };
}

export default async function CheckEmailPage({ searchParams }: PageProps<"/auth/check-email">) {
  const [sp, { t }] = await Promise.all([searchParams, getT()]);
  const email = typeof sp.email === "string" ? sp.email : "";
  return (
    <div className="mx-auto max-w-md">
      <Card className="stagger flex flex-col items-center space-y-4 py-10 text-center">
        {/* a quiet "it arrived" mark: two rings spread out from the tile while it floats */}
        <div className="relative h-14 w-14" aria-hidden="true">
          <span className="mail-ring" />
          <span className="mail-ring" />
          <span className="mail-bob block">
            <IconTile icon={MailCheck} tone="lagoon" size="lg" />
          </span>
        </div>
        <h1 className="text-3xl font-bold">{t.auth.checkTitle}</h1>
        <p className="text-muted">{t.auth.checkBody(email)}</p>
        <ActionForm action={resendVerification} submitLabel={t.auth.resend} pendingLabel={t.common.sending}>
          <input type="hidden" name="email" value={email} />
        </ActionForm>
      </Card>
    </div>
  );
}
