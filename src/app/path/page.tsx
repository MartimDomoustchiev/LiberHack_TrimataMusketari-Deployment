import Link from "next/link";
import { redirect } from "next/navigation";
import { requireOnboarded } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { addStep, deleteStep, moveStep, regeneratePath, toggleStep, updateStep } from "@/app/actions/path";
import { Card, PageHeader, ProgressBar, btnGhost, input, label } from "@/components/ui";
import type { Achievement, PathStep } from "@/lib/types";

export default async function PathPage({ searchParams }: PageProps<"/path">) {
  const sp = await searchParams;
  const { supabase, user, profile } = await requireOnboarded();
  if (profile.role !== "youth") redirect("/dashboard");

  const { data: path } = await supabase.from("paths").select("id, dream").eq("user_id", user.id).maybeSingle();
  const { data: steps } = path
    ? await supabase.from("path_steps").select("*").eq("path_id", path.id).order("position").returns<PathStep[]>()
    : { data: [] as PathStep[] };
  const { data: achievements } = await supabase
    .from("achievements")
    .select("id, step_id, title")
    .eq("user_id", user.id)
    .returns<Pick<Achievement, "id" | "step_id" | "title">[]>();

  const done = steps?.filter((s) => s.done).length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={path ? `Path to: ${path.dream}` : "Your career path"}
        subtitle="Tick steps off as you go. Log what you did on each step to build your profile."
      />

      {sp.notice === "fallback" && (
        <p role="status" className="rounded-xl bg-sand-soft px-3 py-2 text-sm">
          The AI is busy, so we made a starter path you can edit. Use “Change your dream” below to try again for a tailored one.
        </p>
      )}

      {steps && steps.length > 0 && (
        <Card>
          <ProgressBar done={done} total={steps.length} />
        </Card>
      )}

      <ol className="space-y-3">
        {(steps ?? []).map((s, i) => {
          const attached = (achievements ?? []).filter((a) => a.step_id === s.id);
          return (
            <li key={s.id}>
              <Card className={s.done ? "border-success/50" : ""}>
                <div className="flex items-start gap-4">
                  <form action={toggleStep.bind(null, s.id, !s.done)}>
                    <button
                      aria-label={s.done ? `Mark “${s.title}” as not done` : `Mark “${s.title}” as done`}
                      className={`mt-0.5 flex h-7 w-7 items-center justify-center rounded-full border-2 text-sm font-bold ${
                        s.done ? "border-success bg-success text-surface" : "border-accent-2 text-heading hover:border-brand"
                      }`}
                    >
                      {s.done ? "✓" : i + 1}
                    </button>
                  </form>
                  <div className="min-w-0 flex-1">
                    <p className={`font-semibold ${s.done ? "text-muted line-through" : ""}`}>{s.title}</p>
                    {s.description && <p className="mt-1 text-sm text-muted">{s.description}</p>}
                    {attached.length > 0 && (
                      <ul className="mt-2 space-y-1 text-sm">
                        {attached.map((a) => (
                          <li key={a.id} className="text-success">✓ {a.title}</li>
                        ))}
                      </ul>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                      <Link href={`/log?step=${s.id}`} className="font-semibold text-brand">Log an achievement</Link>
                      <form action={moveStep.bind(null, s.id, "up")}><button className="text-muted hover:text-foreground" disabled={i === 0}>↑ Up</button></form>
                      <form action={moveStep.bind(null, s.id, "down")}><button className="text-muted hover:text-foreground" disabled={i === (steps?.length ?? 1) - 1}>↓ Down</button></form>
                      <form action={deleteStep.bind(null, s.id)}><button className="text-muted hover:text-danger">Delete</button></form>
                    </div>
                    <details className="mt-3">
                      <summary className="cursor-pointer text-sm text-muted hover:text-foreground">Edit step</summary>
                      <ActionForm action={updateStep} submitLabel="Save step" pendingLabel="Saving…" className="mt-3 space-y-3">
                        <input type="hidden" name="step_id" value={s.id} />
                        <div>
                          <label htmlFor={`t-${s.id}`} className={label}>Title</label>
                          <input id={`t-${s.id}`} name="title" defaultValue={s.title} required maxLength={80} className={input} />
                        </div>
                        <div>
                          <label htmlFor={`d-${s.id}`} className={label}>Description</label>
                          <textarea id={`d-${s.id}`} name="description" rows={2} defaultValue={s.description} maxLength={400} className={input} />
                        </div>
                      </ActionForm>
                    </details>
                  </div>
                </div>
              </Card>
            </li>
          );
        })}
      </ol>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="mb-3 font-semibold">Add your own step</h2>
          <ActionForm action={addStep} submitLabel="Add step" pendingLabel="Adding…" resetOnSuccess>
            <div>
              <label htmlFor="new-title" className={label}>Step</label>
              <input id="new-title" name="title" required maxLength={80} className={input} />
            </div>
          </ActionForm>
        </Card>
        <Card>
          <h2 className="mb-1 font-semibold">{path ? "Change your dream" : "Pick a dream"}</h2>
          {path && <p className="mb-3 text-sm text-muted">This creates a new path. Your achievements stay, but lose their step link.</p>}
          <ActionForm action={regeneratePath} submitLabel="Create new path" pendingLabel="Building your path…">
            <div>
              <label htmlFor="dream" className={label}>Dream career</label>
              <input id="dream" name="dream" required maxLength={120} defaultValue={path?.dream ?? ""} className={input} />
            </div>
          </ActionForm>
        </Card>
      </div>
      <Link href="/log" className={btnGhost}>Go to my achievements</Link>
    </div>
  );
}
