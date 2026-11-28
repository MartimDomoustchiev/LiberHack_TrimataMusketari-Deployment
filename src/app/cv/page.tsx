import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Download, FileText, MessageCircleQuestionMark, NotebookPen, Printer, WandSparkles,
} from "lucide-react";
import { requireOnboarded } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { ClearNotice } from "@/components/clear-notice";
import { generateCvAction, guidedAnswersAction, saveCvAction } from "@/app/actions/cv";
import { Card, IconTile, PageHeader, btn, btnGhost, input, label, hint } from "@/components/ui";
import type { Achievement, Cv } from "@/lib/types";
import { getT } from "@/lib/i18n/server";
import { isV3Enabled } from "@/lib/contracts/flags";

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
  const titleById = new Map((achievements ?? []).map((a) => [a.id, a.title]));
  // lines whose achievement was deleted are dropped: every line must point at something real
  if (cv) cv.bullets = cv.bullets.filter((b) => titleById.has(b.achievement_id));
  const hasAchievements = (achievements?.length ?? 0) > 0;
  const showDownloads = cv && isV3Enabled();

  return (
    <div className="space-y-6">
      <PageHeader
        icon={FileText}
        tone="lagoon"
        title={C.title}
        subtitle={C.sub}
        action={
          showDownloads ? (
            <div className="flex flex-wrap gap-2">
              <a href="/api/cv/export?format=docx" className={`${btn} min-h-11`}>
                <Download size={16} aria-hidden="true" /> {downloads.docx}
              </a>
              <a
                href="/cv/print?layout=europass"
                target="_blank"
                rel="noopener"
                className={`${btnGhost} min-h-11`}
              >
                <Printer size={16} aria-hidden="true" /> {downloads.pdf}
              </a>
            </div>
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
        <Card className="space-y-3">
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

      <Card className="space-y-3">
        <div className="flex items-center gap-3">
          <IconTile icon={WandSparkles} tone="sun" size="sm" />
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
          <span className="sr-only">{C.genTitle}</span>
        </ActionForm>
      </Card>

      {cv && (
        <Card>
          <h2 className="mb-3 text-lg font-bold">{C.review}</h2>
          <ActionForm action={saveCvAction} submitLabel={C.saveCv} pendingLabel={t.common.saving}>
            <div>
              <label htmlFor="summary" className={label}>{C.summary}</label>
              <textarea id="summary" name="summary" rows={3} defaultValue={cv.summary} maxLength={600} required className={input} />
            </div>
            <fieldset className="space-y-3">
              <legend className={label}>{C.experience}</legend>
              {cv.bullets.map((b) => (
                <div key={b.achievement_id}>
                  <input type="hidden" name="bullet_id" value={b.achievement_id} />
                  <label htmlFor={`b-${b.achievement_id}`} className="mb-1 block text-xs text-muted">
                    {C.from(titleById.get(b.achievement_id) ?? "")}
                  </label>
                  <input id={`b-${b.achievement_id}`} name="bullet_text" defaultValue={b.text} maxLength={220} className={input} />
                </div>
              ))}
              {cv.bullets.length === 0 && <p className="text-sm text-muted">{C.noLines}</p>}
            </fieldset>
            <div>
              <label htmlFor="skills" className={label}>{C.skills}</label>
              <input id="skills" name="skills" defaultValue={cv.skills.join(", ")} className={input} />
            </div>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
