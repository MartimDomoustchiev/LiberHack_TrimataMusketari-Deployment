import Link from "next/link";
import { redirect } from "next/navigation";
import { Award, Check, ChevronDown, ChevronUp, Pencil, Plus, Route, Sparkles, Trash } from "lucide-react";
import { requireOnboarded } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { addStep, deleteStep, moveStep, regeneratePath, toggleStep, updateStep } from "@/app/actions/path";
import { Card, IconTile, PageHeader, ProgressBar, btnGhost, btnSoft, iconBtn, input, label } from "@/components/ui";
import type { Achievement, PathStep } from "@/lib/types";

export const metadata = { title: "My path" };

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

  const list = steps ?? [];
  const done = list.filter((s) => s.done).length;
  const nextId = list.find((s) => !s.done)?.id;

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Route}
        tone="flame"
        title={path ? `Path to: ${path.dream}` : "Your career path"}
        subtitle="Tick steps off as you go. Log what you did on each step to build your profile."
      />

      {sp.notice === "fallback" && (
        <p role="status" className="rounded-2xl bg-sun-soft px-4 py-3 text-sm font-semibold text-sun-ink">
          The AI is busy, so we made a starter path you can edit. Use “Change your dream” below to try again for a tailored one.
        </p>
      )}

      {list.length > 0 && (
        <Card>
          <ProgressBar done={done} total={list.length} />
        </Card>
      )}

      <ol className="relative space-y-4 pl-2">
        {list.map((s, i) => {
          const attached = (achievements ?? []).filter((a) => a.step_id === s.id);
          const isNext = s.id === nextId;
          const last = i === list.length - 1;
          return (
            <li key={s.id} className="relative flex gap-4">
              {/* timeline line */}
              {!last && (
                <span
                  className={`absolute left-[19px] top-11 h-[calc(100%-1rem)] w-1 rounded-full ${s.done ? "bg-lagoon/60" : "bg-border"}`}
                  aria-hidden="true"
                />
              )}
              <form action={toggleStep.bind(null, s.id, !s.done)} className="relative z-10">
                <button
                  aria-label={s.done ? `Mark “${s.title}” as not done` : `Mark “${s.title}” as done`}
                  title={s.done ? "Mark as not done" : "Mark as done"}
                  className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold shadow-card transition hover:scale-105 ${
                    s.done
                      ? "bg-lagoon text-white"
                      : isNext
                        ? "animate-soft-pulse bg-accent text-white"
                        : "border-2 border-border bg-surface text-muted hover:border-brand hover:text-brand"
                  }`}
                >
                  {s.done ? <Check size={18} strokeWidth={3} /> : i + 1}
                </button>
              </form>

              <div
                className={`min-w-0 flex-1 rounded-3xl border bg-surface p-5 shadow-card transition ${
                  isNext ? "border-accent ring-4 ring-accent/10" : s.done ? "border-lagoon/40" : "border-border"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className={`font-heading text-lg font-bold ${s.done ? "text-muted line-through" : "text-heading"}`}>{s.title}</p>
                  {isNext && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-flame-soft px-2.5 py-0.5 text-xs font-bold text-flame-ink">
                      <Sparkles size={12} aria-hidden="true" /> Next up
                    </span>
                  )}
                  {s.done && <span className="rounded-full bg-lagoon-soft px-2.5 py-0.5 text-xs font-bold text-lagoon-ink">Done</span>}
                </div>
                {s.description && <p className="mt-1 text-sm leading-relaxed text-muted">{s.description}</p>}

                {attached.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {attached.map((a) => (
                      <span key={a.id} className="inline-flex items-center gap-1.5 rounded-full bg-lagoon-soft px-3 py-1 text-xs font-bold text-lagoon-ink">
                        <Award size={13} aria-hidden="true" /> {a.title}
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-1">
                  <Link href={`/log?step=${s.id}`} className={`${btnSoft} mr-2`}>
                    <Plus size={14} aria-hidden="true" /> Log an achievement
                  </Link>
                  <form action={moveStep.bind(null, s.id, "up")}>
                    <button className={iconBtn} disabled={i === 0} aria-label={`Move “${s.title}” up`} title="Move up">
                      <ChevronUp size={18} aria-hidden="true" />
                    </button>
                  </form>
                  <form action={moveStep.bind(null, s.id, "down")}>
                    <button className={iconBtn} disabled={last} aria-label={`Move “${s.title}” down`} title="Move down">
                      <ChevronDown size={18} aria-hidden="true" />
                    </button>
                  </form>
                  <form action={deleteStep.bind(null, s.id)}>
                    <button className={`${iconBtn} hover:text-danger`} aria-label={`Delete “${s.title}”`} title="Delete step">
                      <Trash size={16} aria-hidden="true" />
                    </button>
                  </form>
                  <details className="group ml-1">
                    <summary className={`${iconBtn} cursor-pointer list-none`} aria-label={`Edit “${s.title}”`} title="Edit step">
                      <Pencil size={15} aria-hidden="true" />
                    </summary>
                    <ActionForm action={updateStep} submitLabel="Save step" pendingLabel="Saving…" className="mt-3 w-full space-y-3">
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
            </li>
          );
        })}
      </ol>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <div className="mb-3 flex items-center gap-3">
            <IconTile icon={Plus} tone="lagoon" size="sm" />
            <h2 className="text-lg font-bold">Add your own step</h2>
          </div>
          <ActionForm action={addStep} submitLabel="Add step" pendingLabel="Adding…" resetOnSuccess>
            <div>
              <label htmlFor="new-title" className={label}>Step</label>
              <input id="new-title" name="title" required maxLength={80} placeholder="Take a photo course" className={input} />
            </div>
          </ActionForm>
        </Card>
        <Card>
          <div className="mb-1 flex items-center gap-3">
            <IconTile icon={Sparkles} tone="sun" size="sm" />
            <h2 className="text-lg font-bold">{path ? "Change your dream" : "Pick a dream"}</h2>
          </div>
          {path && <p className="mb-3 text-sm text-muted">AI creates a new path. Your achievements stay, but lose their step link.</p>}
          <ActionForm action={regeneratePath} submitLabel="Create new path" pendingLabel="Building your path…">
            <div>
              <label htmlFor="dream" className={label}>Dream career</label>
              <input id="dream" name="dream" required maxLength={120} defaultValue={path?.dream ?? ""} className={input} />
            </div>
          </ActionForm>
        </Card>
      </div>
      <Link href="/log" className={btnGhost}>
        <Award size={16} aria-hidden="true" /> Go to my achievements
      </Link>
    </div>
  );
}
