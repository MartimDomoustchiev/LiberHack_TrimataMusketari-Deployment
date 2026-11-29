import type { Metadata } from "next";
import { BadgeCheck, User } from "lucide-react";
import { confirmLinkedinToken } from "@/app/actions/linkedin";
import { ActionForm } from "@/components/action-form";
import { Card } from "@/components/ui";
import { getT } from "@/lib/i18n/server";
import { linkedinStrings } from "@/lib/i18n/linkedin";
import "@/styles/auth.css";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** The page the confirmation email links to. The button confirms: opening the link alone does nothing. */
export default async function LinkedinConfirmPage({ searchParams }: PageProps<"/linkedin/confirm">) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  const { lang } = await getT();
  const L = linkedinStrings(lang);
  return (
    <div className="mx-auto max-w-md">
      <Card className="stagger">
        {/* two ends that join: the person and their LinkedIn profile */}
        <div className="link-join mb-4 flex items-center justify-center gap-0 text-lagoon-ink" aria-hidden="true">
          <span className="a flex size-12 items-center justify-center rounded-2xl bg-lagoon-soft"><User size={22} /></span>
          <span className="bar block h-1 w-14 rounded-full bg-lagoon/60" />
          <span className="b flex size-12 items-center justify-center rounded-2xl bg-lagoon-soft"><BadgeCheck size={22} /></span>
        </div>
        <h1 className="font-heading text-2xl font-bold text-heading">{L.confirmTitle}</h1>
        {token ? (
          <>
            <p className="mt-2 text-sm text-muted">{L.confirmBody}</p>
            <ActionForm action={confirmLinkedinToken} submitLabel={L.confirmButton} pendingLabel={L.confirming} className="mt-5 space-y-4">
              <input type="hidden" name="token" value={token} />
            </ActionForm>
          </>
        ) : (
          <p className="mt-2 text-sm text-danger">{L.errInvalid}</p>
        )}
      </Card>
    </div>
  );
}
