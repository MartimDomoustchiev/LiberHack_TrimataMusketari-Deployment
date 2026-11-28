import Link from "next/link";
import { FileText } from "lucide-react";
import { requireOnboarded } from "@/lib/session";
import { PrintButton } from "@/components/print-button";
import { EmptyState, btnGhost } from "@/components/ui";
import type { Cv } from "@/lib/types";
import { getT } from "@/lib/i18n/server";
import { isV3Enabled } from "@/lib/contracts/flags";
import { loadCvDocument } from "@/lib/cv-export/load";
import { EuropassPrint } from "./europass";

/** Localize the print page title. */
export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.myCv };
}

/** Show the saved CV using the requested print layout when available. */
export default async function CvPrintPage({ searchParams }: PageProps<"/cv/print">) {
  const { supabase, user, profile } = await requireOnboarded();
  const { t, lang } = await getT();
  if (isV3Enabled() && (await searchParams).layout === "europass") {
    const document = await loadCvDocument({ supabase, user, profile, lang });
    return <EuropassPrint cv={document} missingMessage={t.coach.cvExport.errors.missing} />;
  }
  const { data: cv } = await supabase.from("cvs").select("*").eq("user_id", user.id).maybeSingle<Cv>();
  // shown on the page itself (a redirect here would be streamed under the loading screen and look like a blank page)
  if (!cv || (!cv.summary && cv.bullets.length === 0 && cv.skills.length === 0)) {
    return <EmptyState icon={FileText} tone="flame" title={t.cv.printEmptyTitle} body={t.cv.printEmptyBody} href="/cv" cta={t.cv.generate} />;
  }
  const { data: own } = await supabase.from("achievements").select("id").eq("user_id", user.id);
  const existing = new Set((own ?? []).map((a) => a.id as string));
  cv.bullets = cv.bullets.filter((b) => existing.has(b.achievement_id));

  return (
    <div className="mx-auto max-w-2xl">
      <div className="no-print mb-4 flex gap-3">
        <PrintButton label={t.cv.print} />
        <Link href="/cv" className={btnGhost}>
          {t.cv.backToEditor}
        </Link>
      </div>
      <article className="print-sheet rounded-2xl border border-border bg-surface p-8 sm:p-10">
        <header className="border-b border-border pb-4">
          <h1 className="text-3xl font-bold">{profile.full_name}</h1>
          {profile.headline && <p className="mt-1 text-lg text-muted">{profile.headline}</p>}
          {profile.city && <p className="text-sm text-muted">{profile.city}</p>}
        </header>
        <section className="mt-5">
          <h2 className="text-sm font-bold uppercase tracking-wide text-muted">{t.cv.summary}</h2>
          <p className="mt-2">{cv.summary}</p>
        </section>
        {cv.bullets.length > 0 && (
          <section className="mt-5">
            <h2 className="text-sm font-bold uppercase tracking-wide text-muted">{t.cv.experience}</h2>
            <ul className="mt-2 list-disc space-y-2 pl-5">
              {cv.bullets.map((b) => (
                <li key={b.achievement_id}>{b.text}</li>
              ))}
            </ul>
          </section>
        )}
        {cv.skills.length > 0 && (
          <section className="mt-5">
            <h2 className="text-sm font-bold uppercase tracking-wide text-muted">{t.cv.skills}</h2>
            <p className="mt-2">{cv.skills.join(" · ")}</p>
          </section>
        )}
      </article>
    </div>
  );
}
