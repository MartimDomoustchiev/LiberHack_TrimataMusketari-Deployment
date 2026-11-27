import { notFound } from "next/navigation";
import { requireOnboarded } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { endorse, removeEndorsement, sendMessage } from "@/app/actions/social";
import { Card, ProgressBar, Tag, input, label } from "@/components/ui";
import type { Achievement, Endorsement, PathStep, Profile } from "@/lib/types";

export default async function ProfilePage({ params }: PageProps<"/profile/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const { supabase, user, profile: viewer } = await requireOnboarded();
  const { data: p } = await supabase.from("profiles").select("*").eq("id", id).maybeSingle<Profile>();
  if (!p) notFound();

  const isOwner = p.id === user.id;
  const [{ data: path }, { data: achievements }] = await Promise.all([
    supabase.from("paths").select("id, dream").eq("user_id", p.id).maybeSingle(),
    supabase.from("achievements").select("*").eq("user_id", p.id).order("achieved_on", { ascending: false }).returns<Achievement[]>(),
  ]);
  const { data: steps } = path
    ? await supabase.from("path_steps").select("id, done").eq("path_id", path.id).returns<Pick<PathStep, "id" | "done">[]>()
    : { data: [] as Pick<PathStep, "id" | "done">[] };

  const achievementIds = (achievements ?? []).map((a) => a.id);
  const { data: endorsements } = achievementIds.length
    ? await supabase.from("endorsements").select("*").in("achievement_id", achievementIds).returns<Endorsement[]>()
    : { data: [] as Endorsement[] };
  const endorserIds = [...new Set((endorsements ?? []).map((e) => e.endorser_id))];
  const { data: endorsers } = endorserIds.length
    ? await supabase.from("profiles").select("id, full_name, headline").in("id", endorserIds)
    : { data: [] };
  const endorserById = new Map((endorsers ?? []).map((e) => [e.id as string, e]));

  const canEndorse = viewer.role === "experienced" && !isOwner;
  const canMessage = !isOwner && (viewer.role === "employer" || false);
  const title = p.role === "employer" ? p.company_name || p.full_name : p.full_name;

  return (
    <div className="space-y-6">
      <Card className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
            <p className="text-muted">
              {p.headline}
              {p.city ? ` · ${p.city}` : ""}
            </p>
          </div>
          <Tag>{p.role === "youth" ? "Starting out" : p.role === "experienced" ? "Experienced" : "Employer"}</Tag>
        </div>
        {p.bio && <p>{p.bio}</p>}
        {p.skills.length > 0 && <div className="flex flex-wrap gap-1">{p.skills.map((s) => <Tag key={s}>{s}</Tag>)}</div>}
        {p.open_to.length > 0 && <p className="text-sm text-muted">Open to: {p.open_to.join(", ")}</p>}
        {path && (
          <div className="rounded-xl bg-sand-soft p-4">
            <p className="text-xs font-semibold uppercase text-brand">Career goal</p>
            <p className="mb-2 font-medium">{path.dream}</p>
            {steps && steps.length > 0 && <ProgressBar done={steps.filter((s) => s.done).length} total={steps.length} />}
          </div>
        )}
        {isOwner && !p.is_discoverable && p.role !== "employer" && (
          <p className="text-sm text-muted">Only you can see this profile. Turn on “discoverable” in settings to let employers find you.</p>
        )}
      </Card>

      {canMessage && (
        <Card>
          <h2 className="mb-3 font-semibold">Send a message</h2>
          <ActionForm action={sendMessage} submitLabel="Send message" pendingLabel="Sending…" resetOnSuccess>
            <input type="hidden" name="recipient_id" value={p.id} />
            <div>
              <label htmlFor="body" className={label}>Message</label>
              <textarea id="body" name="body" rows={3} maxLength={2000} required className={input} placeholder={`Hi ${p.full_name.split(" ")[0]}, …`} />
            </div>
          </ActionForm>
        </Card>
      )}

      {p.role !== "employer" && (
        <section aria-labelledby="ach" className="space-y-3">
          <h2 id="ach" className="text-xl font-bold">Achievements</h2>
          {achievements && achievements.length > 0 ? (
            <ul className="space-y-3">
              {achievements.map((a) => {
                const mine = (endorsements ?? []).filter((e) => e.achievement_id === a.id);
                const alreadyEndorsed = mine.some((e) => e.endorser_id === user.id);
                return (
                  <li key={a.id}>
                    <Card className="space-y-2">
                      <div>
                        <p className="font-semibold">{a.title}</p>
                        <p className="text-xs text-muted">{a.achieved_on}</p>
                      </div>
                      {a.description && <p className="text-sm">{a.description}</p>}
                      {a.skills.length > 0 && <div className="flex flex-wrap gap-1">{a.skills.map((s) => <Tag key={s}>{s}</Tag>)}</div>}
                      {a.proof_url && (
                        <a href={a.proof_url} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-brand">View proof ↗</a>
                      )}
                      {mine.map((e) => {
                        const who = endorserById.get(e.endorser_id);
                        return (
                          <blockquote key={e.id} className="rounded-xl border-l-4 border-accent bg-brand-soft p-3 text-sm">
                            <p>“{e.comment}”</p>
                            <footer className="mt-1 flex items-center justify-between text-xs text-muted">
                              <span>{who ? `${who.full_name}${who.headline ? `, ${who.headline}` : ""}` : "Endorsed by an experienced member"}</span>
                              {e.endorser_id === user.id && (
                                <form action={removeEndorsement.bind(null, e.id)}>
                                  <button className="hover:text-danger">Remove</button>
                                </form>
                              )}
                            </footer>
                          </blockquote>
                        );
                      })}
                      {canEndorse && !alreadyEndorsed && (
                        <details>
                          <summary className="cursor-pointer text-sm font-semibold text-brand">Endorse this</summary>
                          <ActionForm action={endorse} submitLabel="Add endorsement" pendingLabel="Saving…" className="mt-3 space-y-3" resetOnSuccess>
                            <input type="hidden" name="achievement_id" value={a.id} />
                            <textarea name="comment" rows={2} maxLength={500} required className={input} placeholder="What did you see that makes this solid?" aria-label="Endorsement comment" />
                          </ActionForm>
                        </details>
                      )}
                    </Card>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted">No achievements to show.</p>
          )}
        </section>
      )}
    </div>
  );
}
