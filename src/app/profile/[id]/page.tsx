import { cache } from "react";
import { notFound } from "next/navigation";
import { Award, BadgeCheck, BriefcaseBusiness, Clock, Crown, ExternalLink, Lock, MapPin, Quote, Send, Star, Target } from "lucide-react";
import { ListingRow } from "@/components/listing-ui";
import { LISTING_CARD_COLUMNS, type ListingCard } from "@/lib/listings";
import { todayInSofia } from "@/lib/dates";
import { getOptionalUser, requireOnboarded } from "@/lib/session";
import { isAnonymousTo, shownAvatar, shownName } from "@/lib/anonymous";

import { ActionForm } from "@/components/action-form";
import { endorse, removeEndorsement, sendMessage } from "@/app/actions/social";
import { Avatar, Card, IconTile, ProgressBar, Tag, btn, input, label, type Tone } from "@/components/ui";
import { FREE_LIMITS, canNetwork, connectionState, isPremium, isVerified, needsVerification, type Achievement, type Connection, type Endorsement, type PathStep, type Profile } from "@/lib/types";
import { ConnectionControls } from "@/components/connection-controls";
import { ReportButton } from "@/components/report-button";
import { PROFILE_COLUMNS } from "@/lib/profile-columns";
import { formatDate, getT } from "@/lib/i18n/server";

const UUID = /^[0-9a-f-]{36}$/i;

type EndorserInfo = { id: string; role: Profile["role"]; full_name: string; headline: string; avatar_path: string | null; is_anonymous: boolean };
type AchievementRow = Achievement & { endorsements: (Endorsement & { endorser: EndorserInfo | null })[] };
type PathRow = { id: string; dream: string; path_steps: Pick<PathStep, "id" | "done">[] };

/** Cached per request: the page and its metadata both need the profile. */
const loadProfile = cache(async (id: string) => {
  if (!UUID.test(id)) return null;
  const { supabase } = await getOptionalUser();
  const { data } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", id).maybeSingle<Profile>();
  return data;
});

export async function generateMetadata({ params }: PageProps<"/profile/[id]">) {
  const [{ id }, { t }] = await Promise.all([params, getT()]);
  return { title: (await loadProfile(id)) ? t.titles.profile : t.titles.notFound };
}

export default async function ProfilePage({ params }: PageProps<"/profile/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const { supabase, user, profile: viewer } = await requireOnboarded();
  const { t } = await getT();
  const P = t.profile;
  const p = await loadProfile(id);
  if (!p) notFound();

  const isOwner = p.id === user.id;
  const viewerPending = needsVerification(viewer);
  const isExperiencedViewer = viewer.role === "experienced" && !isOwner && p.role !== "employer";
  const canEndorse = isExperiencedViewer && !viewerPending;
  const isEmployerViewer = viewer.role === "employer" && !isOwner;
  const canMessage = isEmployerViewer && !viewerPending;
  const title = p.role === "employer" ? p.company_name || p.full_name : shownName(p, user.id, t.common.anonymousProfile);
  const showVerified = p.role !== "youth" && isVerified(p);

  // network: young people and mentors can connect with each other
  // (mentors take part once an admin verified them)
  const networkable = !isOwner && canNetwork(viewer) && canNetwork(p);

  // free employers: how many new conversations are left this month (writing to an applicant is free)
  async function loadContactsLeft(): Promise<number | null> {
    if (!canMessage || isPremium(viewer)) return null;
    const [{ count: existing }, { count: applied }] = await Promise.all([
      supabase.from("messages").select("id", { count: "exact", head: true }).eq("sender_id", user.id).eq("recipient_id", p!.id),
      supabase.from("applications").select("id", { count: "exact", head: true }).eq("applicant_id", p!.id).neq("status", "withdrawn"),
    ]);
    if (existing || applied) return null;
    const { data: started, error } = await supabase.rpc("contacts_this_month");
    return error ? null : Math.max(0, FREE_LIMITS.contactsPerMonth - Number(started ?? 0));
  }

  // Everything below depends only on who this profile is, so it all starts at once. The path with its
  // steps, and each achievement with its endorsements and the people who gave them, come back in one
  // query each (PostgREST embedding) instead of one query after another.
  const [pathRes, achievementsRes, linksRes, contactsLeft, rolesRes] = await Promise.all([
    supabase.from("paths").select("id, dream, path_steps(id, done)").eq("user_id", p.id).maybeSingle<PathRow>(),
    supabase
      .from("achievements")
      .select("*, endorsements(*, endorser:profiles!endorser_id(id, role, full_name, headline, avatar_path, is_anonymous))")
      .eq("user_id", p.id)
      .order("achieved_on", { ascending: false })
      .returns<AchievementRow[]>(),
    networkable
      ? supabase
          .from("connections")
          .select("*")
          .or(`and(requester_id.eq.${user.id},addressee_id.eq.${p.id}),and(requester_id.eq.${p.id},addressee_id.eq.${user.id})`)
          .returns<Connection[]>()
      : Promise.resolve({ data: [] as Connection[], error: null }),
    loadContactsLeft(),
    // company page: the employer's open roles
    p.role === "employer"
      ? supabase
          .from("listings")
          .select(LISTING_CARD_COLUMNS)
          .eq("employer_id", p.id)
          .eq("status", "open")
          .or(`closes_at.is.null,closes_at.gte.${todayInSofia()}`)
          .order("created_at", { ascending: false })
          .returns<ListingCard[]>()
      : Promise.resolve({ data: [] as ListingCard[] }),
  ]);

  const path = pathRes.data ? { id: pathRes.data.id, dream: pathRes.data.dream } : null;
  const steps = pathRes.data?.path_steps ?? [];
  const achievements = achievementsRes.data ?? [];
  const endorsements: Endorsement[] = achievements.flatMap((a) => a.endorsements ?? []);
  const endorserById = new Map(
    achievements.flatMap((a) => a.endorsements ?? []).flatMap((e) => (e.endorser ? [[e.endorser_id, e.endorser] as const] : [])),
  );
  const connection = networkable && !linksRes.error ? connectionState(user.id, p.id, linksRes.data ?? []) : null;
  const roles = rolesRes.data ?? [];

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
        <div className="relative h-28 overflow-hidden bg-linear-to-r from-[#c95800] via-[#ec7000] to-[#ffb36b] sm:h-36" aria-hidden="true">
          <span className="absolute -bottom-16 right-8 h-44 w-44 rounded-full bg-[#6d55f0]/45 blur-2xl" />
          <span className="absolute -top-10 left-1/3 h-32 w-32 rounded-full bg-white/25 blur-2xl" />
        </div>
        <div className="space-y-4 px-5 pb-6 sm:px-8">
          <div className="-mt-12 flex flex-wrap items-end justify-between gap-3">
            <span className="relative z-10 rounded-full ring-4 ring-surface">
              <Avatar name={title} size={96} src={shownAvatar(p, user.id)} />
            </span>
            <div className="flex flex-wrap gap-2">
              {p.role === "employer" && isPremium(p) && (
                <span className="inline-flex items-center gap-1 rounded-full bg-sun-soft px-2.5 py-0.5 text-xs font-bold text-sun-ink">
                  <Crown size={13} aria-hidden="true" /> {t.billing.badge}
                </span>
              )}
              {showVerified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-lagoon-soft px-2.5 py-0.5 text-xs font-bold text-lagoon-ink">
                  <BadgeCheck size={13} aria-hidden="true" /> {t.common.verified}
                </span>
              )}
              <Tag tone={p.role === "youth" ? "flame" : p.role === "experienced" ? "lagoon" : "sun"}>{t.common.roles[p.role]}</Tag>
            </div>
          </div>
          {!isOwner && (
            <ReportButton
              reportedId={p.id}
              target="profile"
              labels={{ button: t.report.button, title: t.report.title, reason: t.report.reason, placeholder: t.report.placeholder, submit: t.report.submit, sending: t.report.sending }}
            />
          )}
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
          {p.skills.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {p.skills.map((s) => (
                <Tag key={s}>{s}</Tag>
              ))}
            </div>
          )}
          {p.open_to.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-sm">
              <span className="font-bold text-heading">{P.openTo}</span>
              {p.open_to.map((o) => (
                <Tag key={o} tone="lagoon">
                  {t.common.openTo[o] ?? o}
                </Tag>
              ))}
            </div>
          )}
          {path && (
            <div className="flex items-center gap-4 rounded-3xl bg-sun-soft p-4">
              <IconTile icon={Target} tone="flame" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold uppercase tracking-wider text-sun-ink">{P.careerGoal}</p>
                <p className="mb-2 font-heading text-lg font-bold text-heading">{path.dream}</p>
                {steps && steps.length > 0 && <ProgressBar done={steps.filter((s) => s.done).length} total={steps.length} t={t} />}
              </div>
            </div>
          )}
          {connection && (
            <div className="rounded-2xl border border-border bg-surface-2 p-4">
              <ConnectionControls state={connection} otherId={p.id} t={t} />
            </div>
          )}
          {isOwner && !p.is_discoverable && p.role !== "employer" && (
            <p className="inline-flex items-center gap-2 rounded-2xl bg-surface-2 px-3 py-2 text-sm text-muted">
              <Lock size={14} aria-hidden="true" /> {P.hiddenOwner}
            </p>
          )}
        </div>
      </div>

      {canMessage && (
        <Card>
          <h2 className="mb-3 flex items-center gap-2 text-xl font-bold">
            <Send size={18} className="text-brand" aria-hidden="true" /> {P.sendMessage}
          </h2>
          {contactsLeft !== null && (
            <p className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-sun-soft px-3 py-2 text-xs font-semibold text-sun-ink">
              {t.billing.contactsLeft(contactsLeft)}
              <a href="/pricing" className="inline-flex items-center gap-1 font-bold text-brand">
                <Crown size={12} aria-hidden="true" /> {t.billing.seePlans}
              </a>
            </p>
          )}
          {contactsLeft === 0 ? (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-dashed border-accent bg-sun-soft p-4">
              <p className="min-w-0 flex-[1_1_14rem] text-sm font-semibold text-sun-ink">{t.billing.limitReached}</p>
              <a href="/pricing" className={btn}>
                <Crown size={16} aria-hidden="true" /> {t.billing.upgrade}
              </a>
            </div>
          ) : (
            <ActionForm action={sendMessage} submitLabel={P.sendMessage} pendingLabel={t.common.sending} resetOnSuccess>
              <input type="hidden" name="recipient_id" value={p.id} />
              <div>
                <label htmlFor="body" className={label}>{P.message}</label>
                <textarea id="body" name="body" rows={3} maxLength={2000} required className={input} placeholder={P.messagePh(shownName(p, user.id, t.common.anonymousProfile).split(" ")[0])} />
              </div>
            </ActionForm>
          )}
        </Card>
      )}
      {isEmployerViewer && viewerPending && (
        <p className="flex items-start gap-2 rounded-2xl bg-sun-soft px-4 py-3 text-sm font-semibold text-sun-ink">
          <Clock size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> {P.lockedMessage}
        </p>
      )}

      {p.role === "employer" && (
        <section aria-labelledby="roles" className="space-y-3">
          <h2 id="roles" className="flex items-center gap-2 text-2xl font-bold">
            <BriefcaseBusiness size={22} className="text-accent" aria-hidden="true" /> {t.jobs.companyRoles}
          </h2>
          {roles.length > 0 ? (
            <ul className="space-y-3">
              {roles.map((l) => <ListingRow key={l.id} l={l} t={t} />)}
            </ul>
          ) : (
            <p className="text-sm text-muted">{t.jobs.companyNoRoles}</p>
          )}
        </section>
      )}

      {p.role !== "employer" && (
        <section aria-labelledby="ach" className="space-y-3">
          <h2 id="ach" className="flex items-center gap-2 text-2xl font-bold">
            <Award size={22} className="text-accent" aria-hidden="true" /> {P.achievements}
          </h2>
          {isExperiencedViewer && viewerPending && (
            <p className="flex items-start gap-2 rounded-2xl bg-sun-soft px-4 py-3 text-sm font-semibold text-sun-ink">
              <Clock size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> {P.lockedEndorse}
            </p>
          )}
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
                          <p className="text-xs font-semibold text-muted">{formatDate(t, a.achieved_on)}</p>
                        </div>
                      </div>
                      {a.description && <p className="text-sm">{a.description}</p>}
                      {a.skills.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {a.skills.map((s) => (
                            <Tag key={s}>{s}</Tag>
                          ))}
                        </div>
                      )}
                      {a.proof_url && (
                        <a href={a.proof_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-bold text-brand">
                          <ExternalLink size={14} aria-hidden="true" /> {t.log.viewProof}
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
                            <footer className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                              <span className="flex min-w-0 items-center gap-2 wrap-anywhere">
                                <Avatar name={who ? shownName(who, user.id, t.common.anonymousProfile) : P.endorsedByMember} size={26} src={who ? shownAvatar(who, user.id) : null} />
                                <span>
                                  <BadgeCheck size={13} className="mr-1 inline text-lagoon" aria-hidden="true" />
                                  {who ? `${shownName(who, user.id, t.common.anonymousProfile)}${who.headline && !isAnonymousTo(who, user.id) ? `, ${who.headline}` : ""}` : P.endorsedByMember}
                                </span>
                              </span>
                              {e.endorser_id === user.id && (
                                <form action={removeEndorsement.bind(null, e.id)}>
                                  <button className="min-h-11 px-2 hover:text-danger">{P.remove}</button>
                                </form>
                              )}
                            </footer>
                          </blockquote>
                        );
                      })}
                      {canEndorse && !alreadyEndorsed && (
                        <details>
                          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-full bg-lagoon-soft px-3.5 py-1.5 text-xs font-bold text-lagoon-ink">
                            <Star size={13} aria-hidden="true" /> {P.endorse}
                          </summary>
                          <ActionForm action={endorse} submitLabel={P.addEndorsement} pendingLabel={t.common.saving} className="mt-3 space-y-3" resetOnSuccess>
                            <input type="hidden" name="achievement_id" value={a.id} />
                            <textarea name="comment" rows={2} maxLength={500} required className={input} placeholder={P.endorsePh} aria-label={P.endorseAria} />
                          </ActionForm>
                        </details>
                      )}
                    </Card>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted">{P.none}</p>
          )}
        </section>
      )}
    </div>
  );
}
