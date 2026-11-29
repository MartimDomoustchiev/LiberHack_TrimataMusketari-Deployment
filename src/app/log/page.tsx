import type { CSSProperties } from "react";
import { requireOnboarded } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { ConfirmDelete } from "@/components/confirm-delete";
import { InlineEditor } from "@/components/inline-editor";
import { todayInSofia } from "@/lib/dates";
import { addAchievement, deleteAchievement, updateAchievement } from "@/app/actions/achievements";
import { Award, ExternalLink, NotebookPen, Pencil, Sparkles } from "lucide-react";
import { Card, EmptyState, IconTile, PageHeader, Tag, input, label, hint, textLink, type Tone } from "@/components/ui";
import { FreshItem } from "@/components/career/fresh-item";
import type { Achievement, PathStep } from "@/lib/types";
import "@/styles/career.css";
import { formatDate, getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.log };
}

export default async function LogPage({ searchParams }: PageProps<"/log">) {
  const { supabase, user, profile } = await requireOnboarded();
  const { t } = await getT();
  const L = t.log;
  if (profile.role === "employer") return <EmptyState icon={Award} title={L.employerTitle} body={L.employerBody} href="/discover" cta={t.nav.findTalent} />;

  const sp = await searchParams;
  const presetStep = typeof sp.step === "string" ? sp.step : "";

  const [{ data: achievements }, { data: path }] = await Promise.all([
    supabase.from("achievements").select("*").eq("user_id", user.id).order("achieved_on", { ascending: false }).returns<Achievement[]>(),
    supabase.from("paths").select("id").eq("user_id", user.id).eq("is_active", true).maybeSingle(),
  ]);
  const { data: steps } = path
    ? await supabase.from("path_steps").select("*").eq("path_id", path.id).order("position").returns<PathStep[]>()
    : { data: [] as PathStep[] };
  const stepTitle = new Map((steps ?? []).map((s) => [s.id, s.title]));
  const today = todayInSofia();

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <div>
        <PageHeader icon={NotebookPen} tone="flame" title={L.title} subtitle={L.sub} />
        <Card>
          <ActionForm action={addAchievement} submitLabel={L.save} pendingLabel={t.common.saving} resetOnSuccess className="cr-cta space-y-4">
            <div>
              <label htmlFor="title" className={label}>{L.what}</label>
              <input id="title" name="title" required maxLength={100} pattern="\s*\S.*\S\s*" title={L.err.title} placeholder={L.whatPh} className={input} />
            </div>
            <div>
              <label htmlFor="description" className={label}>{L.details}</label>
              <textarea id="description" name="description" rows={3} maxLength={600} placeholder={L.detailsPh} className={input} />
            </div>
            <div>
              <label htmlFor="skills" className={label}>{L.skills}</label>
              <input id="skills" name="skills" placeholder={L.skillsPh} className={input} />
              <p className={hint}>{t.common.skillsHint}</p>
            </div>
            {steps && steps.length > 0 && (
              <div>
                <label htmlFor="step_id" className={label}>{L.pathStep}</label>
                <select id="step_id" name="step_id" defaultValue={presetStep} className={input}>
                  <option value="">{L.notLinked}</option>
                  {steps.map((s) => (
                    <option key={s.id} value={s.id}>{s.position}. {s.title}</option>
                  ))}
                </select>
                <p className={hint}>{L.linkHint}</p>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="achieved_on" className={label}>{L.date}</label>
                <input id="achieved_on" name="achieved_on" type="date" defaultValue={today} max={today} className={input} />
              </div>
              <div>
                <label htmlFor="proof_url" className={label}>{L.proof}</label>
                <input id="proof_url" name="proof_url" type="url" placeholder="https://…" className={input} />
              </div>
            </div>
          </ActionForm>
        </Card>
      </div>

      <div>
        <PageHeader as="h2" icon={Award} tone="lagoon" title={L.yourLog} subtitle={L.count(achievements?.length ?? 0)} />
        {achievements && achievements.length > 0 ? (
          <ul className="stagger space-y-3">
            {achievements.map((a, i) => (
              <FreshItem key={a.id} createdAt={(a as Achievement & { created_at?: string }).created_at}>
                <Card className="cr-item cr-lift">
                  <div className="flex items-start justify-between gap-3">
                    <span className="cr-medal"><IconTile icon={Award} tone={(["lagoon", "flame", "sun", "peach"] as Tone[])[i % 4]} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="font-heading text-base font-bold leading-snug text-heading sm:text-lg">{a.title}</p>
                      <p className="text-xs text-muted">
                        {formatDate(t, a.achieved_on)}
                        {a.step_id && stepTitle.get(a.step_id) ? ` · ${L.stepLabel(stepTitle.get(a.step_id)!)}` : ""}
                      </p>
                    </div>
                    <ConfirmDelete action={deleteAchievement.bind(null, a.id)} label={L.deleteAria(a.title)} confirmLabel={t.common.confirmDelete} />
                  </div>
                  {a.description && <p className="mt-2 text-sm">{a.description}</p>}
                  {a.skills.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{a.skills.map((s) => <Tag key={s}>{s}</Tag>)}</div>}
                  {a.proof_url && (
                    <a href={a.proof_url} target="_blank" rel="noopener noreferrer" className={`${textLink} mt-3 gap-1.5 text-sm font-bold text-brand hover:underline`}>
                      <ExternalLink size={14} aria-hidden="true" /> {L.viewProof}
                    </a>
                  )}
                  <InlineEditor
                    className="mt-3"
                    summaryClassName="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1 text-xs font-bold text-muted hover:text-heading"
                    summary={
                      <>
                        <Pencil size={13} aria-hidden="true" /> {t.common.edit}
                      </>
                    }
                    action={updateAchievement}
                    submitLabel={L.saveChanges}
                    pendingLabel={t.common.saving}
                    cancelLabel={t.common.cancel}
                    formClassName="mt-3 space-y-3"
                  >
                      <input type="hidden" name="id" value={a.id} />
                      <p className="rounded-xl bg-sun-soft px-3 py-2 text-xs font-semibold text-sun-ink">
                        {L.editWarning}
                      </p>
                      <div>
                        <label htmlFor={`et-${a.id}`} className={label}>{L.what}</label>
                        <input id={`et-${a.id}`} name="title" defaultValue={a.title} required maxLength={100} pattern="\s*\S.*\S\s*" title={L.err.title} className={input} />
                      </div>
                      <div>
                        <label htmlFor={`ed-${a.id}`} className={label}>{L.details}</label>
                        <textarea id={`ed-${a.id}`} name="description" rows={2} defaultValue={a.description} maxLength={600} className={input} />
                      </div>
                      <div>
                        <label htmlFor={`es-${a.id}`} className={label}>{L.skills}</label>
                        <input id={`es-${a.id}`} name="skills" defaultValue={a.skills.join(", ")} className={input} />
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label htmlFor={`edt-${a.id}`} className={label}>{L.date}</label>
                          <input id={`edt-${a.id}`} name="achieved_on" type="date" defaultValue={a.achieved_on} max={today} className={input} />
                        </div>
                        <div>
                          <label htmlFor={`ep-${a.id}`} className={label}>{L.proofShort}</label>
                          <input id={`ep-${a.id}`} name="proof_url" type="url" defaultValue={a.proof_url ?? ""} className={input} />
                        </div>
                      </div>
                  </InlineEditor>
                </Card>
              </FreshItem>
            ))}
          </ul>
        ) : (
          <div className="space-y-3">
            <EmptyState icon={Sparkles} title={L.emptyTitle} body={L.emptyBody} />
            {/* two faint outlines of the entries that will appear here, so the empty space invites the first one */}
            <div aria-hidden="true" className="space-y-3">
              {[0, 1].map((i) => (
                <div
                  key={i}
                  className="fade-in flex items-center gap-3 rounded-2xl border-2 border-dashed border-border px-4 py-4 opacity-60"
                  style={{ "--i": i + 3 } as CSSProperties}
                >
                  <span className="size-11 shrink-0 rounded-xl bg-surface-2" />
                  <span className="min-w-0 flex-1 space-y-2">
                    <span className="block h-3 w-2/3 rounded-full bg-surface-2" />
                    <span className="block h-2.5 w-1/3 rounded-full bg-surface-2" />
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
