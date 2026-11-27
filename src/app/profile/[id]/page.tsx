import { notFound } from "next/navigation";
import { requireOnboarded } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { endorse, removeEndorsement, sendMessage } from "@/app/actions/social";
import { Award, BadgeCheck, ExternalLink, Lock, MapPin, Quote, Send, Star, Target } from "lucide-react";
import { Avatar, Card, IconTile, ProgressBar, Tag, input, label, type Tone } from "@/components/ui";
import type { Achievement, Endorsement, PathStep, Profile } from "@/lib/types";

export const metadata = { title: "Profile" };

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
      <div className="overflow-hidden rounded-[2rem] border border-border bg-surface shadow-card">
        <div className="relative h-28 overflow-hidden bg-linear-to-r from-[#e76f51] via-[#f4a261] to-[#e9c46a] sm:h-36" aria-hidden="true">
          <span className="absolute -bottom-16 right-8 h-44 w-44 rounded-full bg-[#2a9d8f]/50 blur-2xl" />
          <span className="absolute -top-10 left-1/3 h-32 w-32 rounded-full bg-white/25 blur-2xl" />
        </div>
        <div className="space-y-4 px-5 pb-6 sm:px-8">
          <div className="-mt-12 flex flex-wrap items-end justify-between gap-3">
            <span className="rounded-full ring-4 ring-surface">
              <Avatar name={title} size={96} />
            </span>
            <Tag tone={p.role === "youth" ? "flame" : p.role === "experienced" ? "lagoon" : "sun"}>
              {p.role === "youth" ? "Starting out" : p.role === "experienced" ? "Experienced" : "Employer"}
            </Tag>
          </div>
          <div>
            <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
            {p.headline && <p className="mt-0.5 text-lg text-muted">{p.headline}</p>}
            {p.city && (
              <p className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-muted">
                <MapPin size={14} aria-hidden="true" /> {p.city}
              </p>
            )}
          </div>
          {p.bio && <p className="leading-relaxed">{p.bio}</p>}
          {p.skills.length > 0 && <div className="flex flex-wrap gap-1.5">{p.skills.map((s) => <Tag key={s}>{s}</Tag>)}</div>}
          {p.open_to.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-sm">
              <span className="font-bold text-heading">Open to:</span>
              {p.open_to.map((o) => (
                <Tag key={o} tone="lagoon">{o}</Tag>
              ))}
            </div>
          )}
          {path && (
            <div className="flex items-center gap-4 rounded-3xl bg-sun-soft p-4">
              <IconTile icon={Target} tone="flame" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold uppercase tracking-wider text-sun-ink">Career goal</p>
                <p className="mb-2 font-heading text-lg font-bold text-heading">{path.dream}</p>
                {steps && steps.length > 0 && <ProgressBar done={steps.filter((s) => s.done).length} total={steps.length} />}
              </div>
            </div>
          )}
          {isOwner && !p.is_discoverable && p.role !== "employer" && (
            <p className="inline-flex items-center gap-2 rounded-2xl bg-surface-2 px-3 py-2 text-sm text-muted">
              <Lock size={14} aria-hidden="true" /> Employers can&apos;t find you in search yet. Turn on “discoverable” in settings when you&apos;re ready.
            </p>
          )}
        </div>
      </div>

      {canMessage && (
        <Card>
          <h2 className="mb-3 flex items-center gap-2 text-xl font-bold">
            <Send size={18} className="text-brand" aria-hidden="true" /> Send a message
          </h2>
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
          <h2 id="ach" className="flex items-center gap-2 text-2xl font-bold">
            <Award size={22} className="text-lagoon" aria-hidden="true" /> Achievements
          </h2>
          {achievements && achievements.length > 0 ? (
            <ul className="space-y-3">
              {achievements.map((a, i) => {
                const mine = (endorsements ?? []).filter((e) => e.achievement_id === a.id);
                const alreadyEndorsed = mine.some((e) => e.endorser_id === user.id);
                return (
                  <li key={a.id}>
                    <Card className="space-y-3">
                      <div className="flex items-start gap-3">
                        <IconTile icon={Award} tone={(["lagoon", "flame", "sun", "peach"] as Tone[])[i % 4]} />
                        <div>
                          <p className="font-heading text-lg font-bold text-heading">{a.title}</p>
                          <p className="text-xs font-semibold text-muted">{a.achieved_on}</p>
                        </div>
                      </div>
                      {a.description && <p className="text-sm">{a.description}</p>}
                      {a.skills.length > 0 && <div className="flex flex-wrap gap-1">{a.skills.map((s) => <Tag key={s}>{s}</Tag>)}</div>}
                      {a.proof_url && (
                        <a href={a.proof_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-bold text-brand">
                          <ExternalLink size={14} aria-hidden="true" /> View proof
                        </a>
                      )}
                      {mine.map((e) => {
                        const who = endorserById.get(e.endorser_id);
                        return (
                          <blockquote key={e.id} className="rounded-2xl bg-sun-soft p-4 text-sm">
                            <div className="flex gap-2">
                              <Quote size={18} className="shrink-0 text-accent" aria-hidden="true" />
                              <p className="font-semibold text-heading">“{e.comment}”</p>
                            </div>
                            <footer className="mt-2 flex items-center justify-between gap-2 text-xs text-muted">
                              <span className="flex items-center gap-2">
                                <Avatar name={who?.full_name ?? "Member"} size={26} />
                                <span>
                                  <BadgeCheck size={13} className="mr-1 inline text-lagoon" aria-hidden="true" />
                                  {who ? `${who.full_name}${who.headline ? `, ${who.headline}` : ""}` : "Endorsed by an experienced member"}
                                </span>
                              </span>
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
                          <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-full bg-lagoon-soft px-3.5 py-1.5 text-xs font-bold text-lagoon-ink">
                            <Star size={13} aria-hidden="true" /> Endorse this
                          </summary>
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
