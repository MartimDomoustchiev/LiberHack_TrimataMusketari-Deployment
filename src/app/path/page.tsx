import Link from "next/link";
import { redirect } from "next/navigation";
import { Award, Check, ChevronDown, ChevronUp, Pencil, Plus, Route, Sparkles, Trash } from "lucide-react";
import { requireOnboarded } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { addStep, deleteStep, moveStep, regeneratePath, toggleStep, updateStep } from "@/app/actions/path";
import { Card, IconTile, PageHeader, ProgressBar, btnGhost, btnSoft, iconBtn, input, label } from "@/components/ui";
import type { Achievement, PathStep } from "@/lib/types";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.path };
}


export default async function PathPage({ searchParams }: PageProps<"/path">) {
  const sp = await searchParams;
  const { supabase, user, profile } = await requireOnboarded();
  const { t } = await getT();
  const P = t.path;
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
        title={path ? P.title(path.dream) : P.titleEmpty}
        subtitle={P.sub}
      />

      {sp.notice === "fallback" && (
        <p role="status" className="rounded-2xl bg-sun-soft px-4 py-3 text-sm font-semibold text-sun-ink">
          {P.fallback}
        </p>
      )}

      {list.length > 0 && (
        <Card>
          <ProgressBar done={done} total={list.length} t={t} />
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
                  aria-label={s.done ? P.markNotDone(s.title) : P.markDone(s.title)}
                  title={s.done ? P.markNotDone(s.title) : P.markDone(s.title)}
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
                      <Sparkles size={12} aria-hidden="true" /> {P.nextUp}
                    </span>
                  )}
                  {s.done && <span className="rounded-full bg-lagoon-soft px-2.5 py-0.5 text-xs font-bold text-lagoon-ink">{P.done}</span>}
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
                  <Link href={`/log?step=${s.id}`} className={`${btnSoft} mb-1 w-full justify-center py-2.5 text-sm sm:mb-0 sm:mr-2 sm:w-auto sm:py-1.5 sm:text-xs`}>
                    <Plus size={14} aria-hidden="true" /> {P.logAchievement}
                  </Link>
                  <form action={moveStep.bind(null, s.id, "up")}>
                    <button className={iconBtn} disabled={i === 0} aria-label={P.moveUp(s.title)} title={P.moveUp(s.title)}>
                      <ChevronUp size={18} aria-hidden="true" />
                    </button>
                  </form>
                  <form action={moveStep.bind(null, s.id, "down")}>
                    <button className={iconBtn} disabled={last} aria-label={P.moveDown(s.title)} title={P.moveDown(s.title)}>
                      <ChevronDown size={18} aria-hidden="true" />
                    </button>
                  </form>
                  <form action={deleteStep.bind(null, s.id)}>
                    <button className={`${iconBtn} hover:text-danger`} aria-label={P.deleteStep(s.title)} title={P.deleteStep(s.title)}>
                      <Trash size={16} aria-hidden="true" />
                    </button>
                  </form>
                  <details className="group ml-1 [&[open]]:basis-full">
                    <summary className={`${iconBtn} cursor-pointer list-none`} aria-label={P.editStep(s.title)} title={P.editStep(s.title)}>
                      <Pencil size={15} aria-hidden="true" />
                    </summary>
                    <ActionForm action={updateStep} submitLabel={P.saveStep} pendingLabel={t.common.saving} className="mt-3 w-full space-y-3">
                      <input type="hidden" name="step_id" value={s.id} />
                      <div>
                        <label htmlFor={`t-${s.id}`} className={label}>{P.stepTitle}</label>
                        <input id={`t-${s.id}`} name="title" defaultValue={s.title} required maxLength={80} className={input} />
                      </div>
                      <div>
                        <label htmlFor={`d-${s.id}`} className={label}>{P.stepDescription}</label>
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
            <h2 className="text-lg font-bold">{P.addOwn}</h2>
          </div>
          <ActionForm action={addStep} submitLabel={P.addStep} pendingLabel={P.adding} resetOnSuccess>
            <div>
              <label htmlFor="new-title" className={label}>{P.step}</label>
              <input id="new-title" name="title" required maxLength={80} placeholder={P.stepPh} className={input} />
            </div>
          </ActionForm>
        </Card>
        <Card>
          <div className="mb-1 flex items-center gap-3">
            <IconTile icon={Sparkles} tone="sun" size="sm" />
            <h2 className="text-lg font-bold">{path ? P.changeDream : P.pickDream}</h2>
          </div>
          {path && <p className="mb-3 text-sm text-muted">{P.changeNote}</p>}
          <ActionForm action={regeneratePath} submitLabel={P.newPath} pendingLabel={t.onboarding.building}>
            <div>
              <label htmlFor="dream" className={label}>{P.dreamCareer}</label>
              <input id="dream" name="dream" required maxLength={120} defaultValue={path?.dream ?? ""} className={input} />
            </div>
          </ActionForm>
        </Card>
      </div>
      <Link href="/log" className={btnGhost}>
        <Award size={16} aria-hidden="true" /> {P.goLog}
      </Link>
    </div>
  );
}
