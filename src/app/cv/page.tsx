import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronDown, Download, FileText, Link2, MessageCircleQuestionMark, NotebookPen, Printer, WandSparkles } from "lucide-react";
import { requireOnboarded } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { ClearNotice } from "@/components/clear-notice";
import { deleteCvUpload, generateCvAction, guidedAnswersAction, importCvFromLinkedin, uploadCvFile } from "@/app/actions/cv";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Card, IconTile, PageHeader, btn, input, label, hint } from "@/components/ui";
import type { Achievement, Cv } from "@/lib/types";
import { getT } from "@/lib/i18n/server";
import { isV3Enabled } from "@/lib/contracts/flags";
import { FileDrop } from "@/components/career/file-drop";
import "@/styles/career.css";

/** Localize the CV editor title. */
export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.cv };
}

const GUIDED_NAMES = ["school", "help", "proud"] as const;

/** Show the CV editor and the available print or download actions. */
export default async function CvPage({ searchParams }: PageProps<"/cv">) {
  const { supabase, user, profile } = await requireOnboarded();
  if (profile.role === "employer") redirect("/dashboard");
  const [sp, { t }] = await Promise.all([searchParams, getT()]);
  const C = t.cv;
  const downloads = t.coach.cvExport;

  const [{ data: cv }, { data: achievements }] = await Promise.all([
    supabase.from("cvs").select("*").eq("user_id", user.id).maybeSingle<Cv>(),
    supabase.from("achievements").select("*").eq("user_id", user.id).order("achieved_on", { ascending: false }).returns<Achievement[]>(),
  ]);
  const { data: uploadRows } = await supabase.from("cv_uploads").select("id, file_name, kind, size_bytes").eq("user_id", user.id).order("created_at");
  const uploads = uploadRows ?? [];
  const { data: linkedinRows } = await supabase.rpc("my_linkedin");
  const linkedin = (linkedinRows as { username: string | null; verified_at: string | null }[] | null)?.[0];
  const linkedinVerified = Boolean(linkedin?.username && linkedin.verified_at);
  const titleById = new Map((achievements ?? []).map((a) => [a.id, a.title]));
  // lines whose achievement was deleted are dropped: every line must point at something real
  if (cv) cv.bullets = cv.bullets.filter((b) => titleById.has(b.achievement_id));
  const hasAchievements = (achievements?.length ?? 0) > 0;
  const showDownloads = cv && isV3Enabled();

  return (
    <div className="stagger space-y-6">
      <PageHeader
        icon={FileText}
        tone="lagoon"
        title={C.title}
        subtitle={C.sub}
        action={
          showDownloads ? (
            <details className="group relative">
              <summary className={`${btn} min-h-11 cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
                <Download size={16} aria-hidden="true" /> {downloads.menu}
                <ChevronDown size={16} aria-hidden="true" className="transition group-open:rotate-180" />
              </summary>
              <div className="cr-menu absolute right-0 z-20 mt-2 flex min-w-56 flex-col gap-1 rounded-2xl border border-border bg-surface p-2 shadow-lift">
                <a href="/api/cv/export?format=docx" className="rounded-xl px-3 py-2.5 text-sm font-bold text-heading hover:bg-surface-2">
                  {downloads.docx}
                </a>
                <a href="/cv/print?layout=europass" target="_blank" rel="noopener" className="rounded-xl px-3 py-2.5 text-sm font-bold text-heading hover:bg-surface-2">
                  {downloads.pdf}
                </a>
              </div>
            </details>
          ) : cv ? (
            <Link href="/cv/print" className={btn}>
              <Printer size={16} aria-hidden="true" /> {C.print}
            </Link>
          ) : undefined
        }
      />

      {sp.notice === "answers" && hasAchievements && (
        <p role="status" className="rounded-2xl bg-success-soft px-4 py-3 text-sm font-semibold text-success">
          <ClearNotice />
          {C.answersSaved}
        </p>
      )}

      {!hasAchievements && (
        <Card className="cr-cta space-y-3">
          <div className="flex items-center gap-3">
            <IconTile icon={MessageCircleQuestionMark} tone="peach" size="sm" />
            <h2 className="text-lg font-bold">{C.guidedTitle}</h2>
          </div>
          <p className="text-sm text-muted">{C.guidedBody}</p>
          <ActionForm action={guidedAnswersAction} submitLabel={C.saveAnswers} pendingLabel={t.common.saving}>
            {GUIDED_NAMES.map((name, i) => (
              <div key={name}>
                <label htmlFor={name} className={label}>{C.q[i][0]}</label>
                <input id={name} name={name} maxLength={200} placeholder={C.q[i][1]} className={input} />
              </div>
            ))}
          </ActionForm>
          <p className={hint}>
            {C.orLog}{" "}
            <Link href="/log" className="font-semibold text-brand">
              <NotebookPen size={12} className="mr-1 inline" aria-hidden="true" />
              {C.orLogLink}
            </Link>
            .
          </p>
        </Card>
      )}

      {linkedinVerified ? (
        <Card className="space-y-3">
          <div className="flex items-center gap-3">
            <IconTile icon={Link2} tone="lagoon" size="sm" />
            <h2 className="text-lg font-bold">{C.linkedinTitle}</h2>
          </div>
          <p className="text-sm text-muted">{C.linkedinBody}</p>
          <ActionForm action={importCvFromLinkedin} submitLabel={C.linkedinButton} pendingLabel={t.common.saving} className="space-y-4">
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" name="consent" required className="mt-1 h-4 w-4 accent-brand" />
              <span>{C.linkedinConsent}</span>
            </label>
          </ActionForm>
        </Card>
      ) : (
        <Card className="space-y-2">
          <p className="text-sm text-muted">
            <Link href="/settings#linkedin-title" className="font-semibold text-brand">{C.linkedinNotLinked}</Link>
          </p>
        </Card>
      )}

      <Card className="space-y-3">
        <div className="flex items-center gap-3">
          <IconTile icon={FileText} tone="lagoon" size="sm" />
          <h2 className="text-lg font-bold">{C.uploadTitle}</h2>
        </div>
        <p className="text-sm text-muted">{C.uploadBody}</p>
        <ActionForm action={uploadCvFile} submitLabel={C.uploadButton} pendingLabel={C.uploadPending} resetOnSuccess className="space-y-3">
          <FileDrop name="file" accept=".txt,.docx,.pdf" required ariaLabel={C.uploadTitle} />
        </ActionForm>
        {uploads.length === 0 ? (
          <p className="text-sm text-muted">{C.uploadEmpty}</p>
        ) : (
          <ul className="stagger space-y-2">
            {uploads.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border px-3 py-2 text-sm">
                <span className="min-w-0 break-all font-semibold text-heading">
                  {u.file_name} <span className="text-muted">· {u.kind.toUpperCase()}</span>
                </span>
                <ConfirmDelete action={deleteCvUpload.bind(null, u.id)} label={C.fileDelete} text={C.fileDelete} confirmLabel={C.fileDeleteConfirm} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* the one highlighted action of the page: a warmer card, a raised button that sinks when pressed, a wand that tilts */}
      <Card className={`cr-wand-host space-y-3 ${hasAchievements ? "cr-cta border-brand/40 bg-linear-to-br from-surface via-surface to-brand-soft" : ""}`}>
        <div className="flex items-center gap-3">
          <span className="cr-wand"><IconTile icon={WandSparkles} tone="sun" size="sm" /></span>
          <h2 className="text-lg font-bold">{cv ? C.regenTitle : C.genTitle}</h2>
        </div>
        {cv && <p className="text-sm text-muted">{C.regenNote}</p>}
        <ActionForm
          action={generateCvAction}
          submitLabel={cv ? C.regen : C.generate}
          pendingLabel={C.writing}
          disabled={!hasAchievements}
          note={C.needAchievements}
        >
          <fieldset className="stagger space-y-2">
            <legend className={label}>{C.pickTitle}</legend>
            <p className={hint}>{C.pickBody}</p>
            {(achievements ?? []).map((a) => (
              <label key={a.id} className="flex items-start gap-3 rounded-xl px-2 py-1.5 text-sm hover:bg-surface-2">
                <input type="checkbox" name="include" value={a.id} defaultChecked className="mt-1 h-4 w-4 accent-brand" />
                <span className="font-semibold text-heading">{a.title}</span>
              </label>
            ))}
          </fieldset>
        </ActionForm>
      </Card>

    </div>
  );
}
