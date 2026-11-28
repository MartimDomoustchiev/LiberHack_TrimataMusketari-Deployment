import Link from "next/link";
import { redirect } from "next/navigation";
import { Award, ChevronDown, ChevronUp, Pencil, Plus, Route, Sparkles } from "lucide-react";
import { requireOnboarded } from "@/lib/session";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { InlineEditor } from "@/components/inline-editor";
import { StepToggle } from "@/components/step-toggle";
import { ConfirmDelete } from "@/components/confirm-delete";
import { ClearNotice } from "@/components/clear-notice";
import { CertificatesSection } from "@/components/career/certificates-section";
import { CreatePathForm } from "@/components/learn/path/create-path-form";
import { CompatBar } from "@/components/career/compat-bar";
import { EmptyWorld, World } from "@/components/learn/game/world";
import { careerTheme } from "@/lib/learn/game";
import { addStep, deleteStep, dismissPathTranslation, moveStep, regeneratePath, translatePathAction, updateStep } from "@/app/actions/path";
import { isV3Enabled } from "@/lib/contracts/flags";
import { stepsToTranslate } from "@/lib/paths";
import { cookies } from "next/headers";
import { Card, IconTile, PageHeader, ProgressBar, btnGhost, btnSoft, iconBtn, input, label } from "@/components/ui";
import type { Achievement, PathStep } from "@/lib/types";
import { getT } from "@/lib/i18n/server";
import { loadPathCompatibility, loadPathView } from "./path-data";
import { fromLesson, loadWorld } from "./world-data";

export const maxDuration = 180;

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.path };
}


export default async function PathPage({ searchParams }: PageProps<"/path">) {
  const sp = await searchParams;
  const { supabase, user, profile } = await requireOnboarded();
  const { lang, t } = await getT();
  const P = t.path;
  const v3Enabled = isV3Enabled();
  if (profile.role === "employer" || (!v3Enabled && profile.role !== "youth")) redirect("/dashboard");

  const { data: path, error: pathError } = await supabase.from("paths").select("id, dream").eq("user_id", user.id).maybeSingle();
  // A failed read cannot tell us whether creating a path would replace one.
  const createForm = v3Enabled && !pathError
    ? <CreatePathForm copy={t.learn.path.create} existingDream={path?.dream ?? null} />
    : null;
  // "Моят път" is the learning game: the v3 path drawn as a world of levels (the map used to live on /learn).
  if (v3Enabled && path) {
    const view = await loadPathView(supabase, user.id, path.id);
    if (view) {
      const [world, compat] = await Promise.all([
        loadWorld(supabase, user.id, view, t),
        loadPathCompatibility(supabase, user.id, path.id),
      ]);
      const G = t.learn.game;
      return (
        <div className="space-y-10">
          <World
            lang={lang} chapters={world.chapters} stats={world.stats} theme={careerTheme(path.dream)} dream={path.dream}
            currentId={world.currentId} fromId={fromLesson(sp.from)}
          />
          <section id="path-more" aria-labelledby="path-more-title" className="mx-auto max-w-2xl scroll-mt-28 space-y-4">
            <h2 id="path-more-title" className="text-2xl font-extrabold text-heading">{G.dreamTitle}: <span className="text-accent-text">{path.dream}</span></h2>
            {compat && <CompatBar compat={compat} lang={lang} />}
            {/* Ranked for the whole path (DEN-5), so it is shown once instead of under every chapter. */}
            <CertificatesSection userId={user.id} />
            {createForm}
          </section>
        </div>
      );
    }
  }

  // No v3 path yet: the fox invites the learner, with the form to build the world in its card.
  // An old path without chapters (made before the game) gets the same screen, with its dream filled in: one tap
  // builds the world of lessons for it. It replaces the old steps, which have no lessons to keep.
  if (v3Enabled && !pathError) {
    const dream = typeof path?.dream === "string" ? path.dream : "";
    return (
      <EmptyWorld lang={lang} theme={careerTheme(dream)}>
        <CreatePathForm copy={t.learn.path.create} existingDream={null} initialDream={dream} bare submitLabel={t.learn.game.emptyCta} />
      </EmptyWorld>
    );
  }

  // Experienced job seekers can create a v3 path via the hub. The legacy editor is youth-only.
  if (profile.role !== "youth") {
    return (
      <>
        <PageHeader icon={Route} tone="flame" title={t.learn.path.titleEmpty} />
        {createForm}
      </>
    );
  }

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
  // steps in another language than the site (AI steps and steps added from listings can differ)
  const dismissed = (await cookies()).get("path_translate_dismissed")?.value === lang;
  const toTranslate = dismissed ? 0 : stepsToTranslate(list, lang).length;

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Route}
        tone="flame"
        title={path ? P.title(path.dream) : P.titleEmpty}
        subtitle={P.sub}
      />

      {!path && createForm}

      {sp.notice === "fallback" && (
        <p role="status" className="rounded-2xl bg-sun-soft px-4 py-3 text-sm font-semibold text-sun-ink">
          <ClearNotice />
          {P.fallback}
        </p>
      )}

      {toTranslate > 0 && (
        <div role="region" aria-label={P.translate.banner} className="flex flex-col gap-3 rounded-2xl bg-lavender px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="min-w-0 text-sm font-semibold text-lagoon-ink sm:flex-1">{P.translate.banner}</p>
          <div className="flex flex-wrap items-center gap-2">
            <ActionForm action={translatePathAction} submitLabel={P.translate.button} pendingLabel={P.translate.translating} className="">
              <span className="sr-only">{P.translate.banner}</span>
            </ActionForm>
            <form action={dismissPathTranslation}>
              <SubmitButton className={btnGhost}>{P.translate.dismiss}</SubmitButton>
            </form>
          </div>
        </div>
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
              <StepToggle
                stepId={s.id}
                done={s.done}
                isNext={isNext}
                index={i}
                markDoneLabel={P.markDone(s.title)}
                markNotDoneLabel={P.markNotDone(s.title)}
              />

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
                    <SubmitButton className={iconBtn} disabled={i === 0} aria-label={P.moveUp(s.title)} title={P.moveUp(s.title)}>
                      <ChevronUp size={18} aria-hidden="true" />
                    </SubmitButton>
                  </form>
                  <form action={moveStep.bind(null, s.id, "down")}>
                    <SubmitButton className={iconBtn} disabled={last} aria-label={P.moveDown(s.title)} title={P.moveDown(s.title)}>
                      <ChevronDown size={18} aria-hidden="true" />
                    </SubmitButton>
                  </form>
                  <ConfirmDelete action={deleteStep.bind(null, s.id)} label={P.deleteStep(s.title)} confirmLabel={t.common.confirmDelete} />
                  <InlineEditor
                    className="group ml-1 [&[open]]:basis-full"
                    summaryClassName={`${iconBtn} cursor-pointer list-none`}
                    summaryLabel={P.editStep(s.title)}
                    summary={<Pencil size={15} aria-hidden="true" />}
                    action={updateStep}
                    submitLabel={P.saveStep}
                    pendingLabel={t.common.saving}
                    cancelLabel={t.common.cancel}
                    formClassName="mt-3 w-full space-y-3"
                  >
                    <input type="hidden" name="step_id" value={s.id} />
                    <div>
                      <label htmlFor={`t-${s.id}`} className={label}>{P.stepTitle}</label>
                      <input id={`t-${s.id}`} name="title" defaultValue={s.title} required maxLength={80} pattern="\s*\S.*\S\s*" title={P.err.title} className={input} />
                    </div>
                    <div>
                      <label htmlFor={`d-${s.id}`} className={label}>{P.stepDescription}</label>
                      <textarea id={`d-${s.id}`} name="description" rows={2} defaultValue={s.description} maxLength={400} className={input} />
                    </div>
                  </InlineEditor>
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
              <input id="new-title" name="title" required maxLength={80} pattern="\s*\S.*\S\s*" title={P.err.title} placeholder={P.stepPh} className={input} />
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
      {path && createForm}
    </div>
  );
}
