import Link from "next/link";
import { redirect } from "next/navigation";
import { requireOnboarded } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { generateCvAction, guidedAnswersAction, saveCvAction } from "@/app/actions/cv";
import { FileText, Printer, WandSparkles } from "lucide-react";
import { Card, IconTile, PageHeader, btn, input, label, hint } from "@/components/ui";
import type { Achievement, Cv } from "@/lib/types";

export const metadata = { title: "CV builder" };

export default async function CvPage() {
  const { supabase, user, profile } = await requireOnboarded();
  if (profile.role === "employer") redirect("/dashboard");

  const [{ data: cv }, { data: achievements }] = await Promise.all([
    supabase.from("cvs").select("*").eq("user_id", user.id).maybeSingle<Cv>(),
    supabase.from("achievements").select("*").eq("user_id", user.id).order("achieved_on", { ascending: false }).returns<Achievement[]>(),
  ]);
  const titleById = new Map((achievements ?? []).map((a) => [a.id, a.title]));
  // lines whose achievement was deleted are dropped: every line must point at something real
  if (cv) cv.bullets = cv.bullets.filter((b) => titleById.has(b.achievement_id));
  const hasAchievements = (achievements?.length ?? 0) > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        icon={FileText}
        tone="lagoon"
        title="AI CV builder"
        subtitle="We write the CV from what you logged. Every line is tied to something you really did. Nothing is invented."
        action={
          cv ? (
            <Link href="/cv/print" className={btn}>
              <Printer size={16} aria-hidden="true" /> Print / save as PDF
            </Link>
          ) : undefined
        }
      />

      {!hasAchievements && (
        <Card className="space-y-3">
          <h2 className="font-semibold">Nothing logged yet? Start with three questions</h2>
          <p className="text-sm text-muted">Your answers become your first achievements. Leave blank what doesn&apos;t apply.</p>
          <ActionForm action={guidedAnswersAction} submitLabel="Save my answers" pendingLabel="Saving…">
            <div>
              <label htmlFor="school" className={label}>Something you did at school or in a course</label>
              <input id="school" name="school" maxLength={200} placeholder="Presented a science project to the class" className={input} />
            </div>
            <div>
              <label htmlFor="help" className={label}>A time you helped someone or a group</label>
              <input id="help" name="help" maxLength={200} placeholder="Organised a charity bake sale" className={input} />
            </div>
            <div>
              <label htmlFor="proud" className={label}>Something you&apos;re proud of</label>
              <input id="proud" name="proud" maxLength={200} placeholder="Learned to edit videos on my own" className={input} />
            </div>
          </ActionForm>
          <p className={hint}>Or <Link href="/log" className="font-semibold text-brand">log an achievement with details</Link>.</p>
        </Card>
      )}

      <Card className="space-y-3">
        <div className="flex items-center gap-3">
          <IconTile icon={WandSparkles} tone="sun" size="sm" />
          <h2 className="text-lg font-bold">{cv ? "Regenerate with AI" : "Generate your CV"}</h2>
        </div>
        {cv && <p className="text-sm text-muted">This replaces your current CV, including your edits.</p>}
        <ActionForm action={generateCvAction} submitLabel={cv ? "Regenerate CV" : "Generate my CV"} pendingLabel="Writing your CV…">
          <span className="sr-only">Generate CV from {achievements?.length ?? 0} achievements</span>
        </ActionForm>
      </Card>

      {cv && (
        <Card>
          <h2 className="mb-3 font-semibold">Review and edit</h2>
          <ActionForm action={saveCvAction} submitLabel="Save CV" pendingLabel="Saving…">
            <div>
              <label htmlFor="summary" className={label}>Summary</label>
              <textarea id="summary" name="summary" rows={3} defaultValue={cv.summary} maxLength={600} required className={input} />
            </div>
            <fieldset className="space-y-3">
              <legend className={label}>Experience</legend>
              {cv.bullets.map((b) => (
                <div key={b.achievement_id}>
                  <input type="hidden" name="bullet_id" value={b.achievement_id} />
                  <label htmlFor={`b-${b.achievement_id}`} className="mb-1 block text-xs text-muted">
                    From: {titleById.get(b.achievement_id) ?? "achievement"}
                  </label>
                  <input id={`b-${b.achievement_id}`} name="bullet_text" defaultValue={b.text} maxLength={220} className={input} />
                </div>
              ))}
              {cv.bullets.length === 0 && <p className="text-sm text-muted">No lines yet. Log achievements and regenerate.</p>}
            </fieldset>
            <div>
              <label htmlFor="skills" className={label}>Skills</label>
              <input id="skills" name="skills" defaultValue={cv.skills.join(", ")} className={input} />
            </div>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
