import { requireOnboarded } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { addAchievement, deleteAchievement } from "@/app/actions/achievements";
import { Award, ExternalLink, NotebookPen, Sparkles, Trash } from "lucide-react";
import { Card, EmptyState, IconTile, PageHeader, Tag, iconBtn, input, label, hint, type Tone } from "@/components/ui";
import type { Achievement, PathStep } from "@/lib/types";

export default async function LogPage({ searchParams }: PageProps<"/log">) {
  const { supabase, user, profile } = await requireOnboarded();
  if (profile.role === "employer") return <EmptyState icon={Award} title="Achievements are for job seekers" body="Use “Find talent” to discover people." href="/discover" cta="Find talent" />;

  const sp = await searchParams;
  const presetStep = typeof sp.step === "string" ? sp.step : "";

  const [{ data: achievements }, { data: path }] = await Promise.all([
    supabase.from("achievements").select("*").eq("user_id", user.id).order("achieved_on", { ascending: false }).returns<Achievement[]>(),
    supabase.from("paths").select("id").eq("user_id", user.id).maybeSingle(),
  ]);
  const { data: steps } = path
    ? await supabase.from("path_steps").select("*").eq("path_id", path.id).order("position").returns<PathStep[]>()
    : { data: [] as PathStep[] };
  const stepTitle = new Map((steps ?? []).map((s) => [s.id, s.title]));
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <div>
        <PageHeader icon={NotebookPen} tone="flame" title="Log an achievement" subtitle="A project, a course, a competition, a volunteer task, a job. Small things count." />
        <Card>
          <ActionForm action={addAchievement} submitLabel="Save achievement" pendingLabel="Saving…" resetOnSuccess>
            <div>
              <label htmlFor="title" className={label}>What did you do?</label>
              <input id="title" name="title" required maxLength={100} placeholder="Designed a logo for the school club" className={input} />
            </div>
            <div>
              <label htmlFor="description" className={label}>Details</label>
              <textarea id="description" name="description" rows={3} maxLength={600} placeholder="What was your part? What was the result?" className={input} />
            </div>
            <div>
              <label htmlFor="skills" className={label}>Skills used</label>
              <input id="skills" name="skills" placeholder="Figma, Teamwork" className={input} />
              <p className={hint}>Separate with commas.</p>
            </div>
            {steps && steps.length > 0 && (
              <div>
                <label htmlFor="step_id" className={label}>Path step (optional)</label>
                <select id="step_id" name="step_id" defaultValue={presetStep} className={input}>
                  <option value="">Not linked to a step</option>
                  {steps.map((s) => (
                    <option key={s.id} value={s.id}>{s.position}. {s.title}</option>
                  ))}
                </select>
                <p className={hint}>Linking marks the step as done.</p>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="achieved_on" className={label}>Date</label>
                <input id="achieved_on" name="achieved_on" type="date" defaultValue={today} max={today} className={input} />
              </div>
              <div>
                <label htmlFor="proof_url" className={label}>Proof link (optional)</label>
                <input id="proof_url" name="proof_url" type="url" placeholder="https://…" className={input} />
              </div>
            </div>
          </ActionForm>
        </Card>
      </div>

      <div>
        <PageHeader icon={Award} tone="lagoon" title="Your log" subtitle={`${achievements?.length ?? 0} logged so far`} />
        {achievements && achievements.length > 0 ? (
          <ul className="space-y-3">
            {achievements.map((a, i) => (
              <li key={a.id}>
                <Card className="transition hover:shadow-lift">
                  <div className="flex items-start justify-between gap-3">
                    <IconTile icon={Award} tone={(["lagoon", "flame", "sun", "peach"] as Tone[])[i % 4]} />
                    <div className="min-w-0 flex-1">
                      <p className="font-heading text-lg font-bold text-heading">{a.title}</p>
                      <p className="text-xs text-muted">
                        {a.achieved_on}
                        {a.step_id && stepTitle.get(a.step_id) ? ` · Step: ${stepTitle.get(a.step_id)}` : ""}
                      </p>
                    </div>
                    <form action={deleteAchievement.bind(null, a.id)}>
                      <button className={`${iconBtn} hover:text-danger`} aria-label={`Delete ${a.title}`} title="Delete">
                        <Trash size={16} aria-hidden="true" />
                      </button>
                    </form>
                  </div>
                  {a.description && <p className="mt-2 text-sm">{a.description}</p>}
                  {a.skills.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{a.skills.map((s) => <Tag key={s}>{s}</Tag>)}</div>}
                  {a.proof_url && (
                    <a href={a.proof_url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-brand">
                      <ExternalLink size={14} aria-hidden="true" /> View proof
                    </a>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={Sparkles} title="Nothing logged yet" body="Add your first achievement. It builds your profile and your CV." />
        )}
      </div>
    </div>
  );
}
