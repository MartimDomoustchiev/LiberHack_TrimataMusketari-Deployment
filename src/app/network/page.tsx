import Link from "next/link";
import { BadgeCheck, Eye, MapPin, Search, ShieldCheck, Sparkles, UserPlus, Users } from "lucide-react";
import { SectionTabs } from "@/components/section-tabs";
import { requireOnboarded } from "@/lib/session";
import { shownAvatar, shownName } from "@/lib/anonymous";

import { ConnectionControls } from "@/components/connection-controls";
import { Avatar, Card, EmptyState, IconTile, PageHeader, Tag, btn, input, label } from "@/components/ui";
import { canNetwork, connectionState, isVerified, type Connection, type Profile } from "@/lib/types";
import { PROFILE_COLUMNS } from "@/lib/profile-columns";
import { getT } from "@/lib/i18n/server";
import type { Dict } from "@/lib/i18n/dictionaries";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.network };
}

type Person = Profile & { dream?: string | null };

function words(text: string): string[] {
  return text.toLowerCase().split(/[^\p{L}\p{N}+#]+/u).filter((w) => w.length > 2);
}

/** Why this person is a good match for me (shown as tags, also used to sort suggestions). */
function reasons(me: Person, other: Person, t: Dict): { score: number; tags: string[] } {
  const tags: string[] = [];
  let score = 0;
  const mySkills = new Set(me.skills.map((s) => s.toLowerCase()));
  const shared = other.skills.filter((s) => mySkills.has(s.toLowerCase())).length;
  if (me.dream && other.dream && words(me.dream).some((w) => words(other.dream!).includes(w))) {
    tags.push(t.network.reason.sameDream);
    score += 3;
  }
  if (shared > 0) {
    tags.push(t.network.reason.sharedSkills(shared));
    score += shared;
  }
  if (me.city && other.city && me.city.trim().toLowerCase() === other.city.trim().toLowerCase()) {
    tags.push(t.network.reason.sameCity);
    score += 1;
  }
  if (me.role === "youth" && other.role === "experienced") {
    tags.push(t.network.reason.mentor);
    score += 1;
  }
  return { score, tags };
}

export default async function NetworkPage({ searchParams }: PageProps<"/network">) {
  const { supabase, user, profile } = await requireOnboarded();
  const [sp, { t }] = await Promise.all([searchParams, getT()]);
  const N = t.network;

  if (profile.role === "employer") {
    return <EmptyState icon={Users} title={N.title} body={N.employersNote} href="/discover" cta={t.nav.findTalent} />;
  }
  const header = (
    <>
      <PageHeader icon={Users} tone="lagoon" title={N.title} subtitle={N.sub} />
      <SectionTabs page="/network" profile={profile} t={t} />
    </>
  );
  if (!canNetwork(profile)) {
    return (
      <div>
        {header}
        <EmptyState icon={Users} title={N.title} body={N.lockedPending} href="/settings" cta={t.common.settings} />
      </div>
    );
  }

  const { data: rows, error } = await supabase
    .from("connections")
    .select("*")
    .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
    .returns<Connection[]>();
  if (error) {
    return (
      <div className="space-y-6">
        {header}
        <p role="status" className="rounded-2xl bg-sun-soft px-4 py-3 text-sm font-semibold text-sun-ink">{N.notReady}</p>
      </div>
    );
  }
  const connections = rows ?? [];

  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim().slice(0, 100) : "");
  const q = get("q");
  const role = get("role");

  // people I can find: visible young people and mentors (never employers, never me)
  const [{ data: people }, { data: myPath }] = await Promise.all([
    supabase
      .from("profiles")
      .select(PROFILE_COLUMNS)
      .eq("is_discoverable", true)
      .eq("onboarded", true)
      .in("role", ["youth", "experienced"])
      .or("role.eq.youth,is_verified.eq.true") // mentors waiting for verification aren't in the network yet
      .neq("id", user.id)
      .order("created_at", { ascending: false })
      .limit(200)
      .returns<Profile[]>(),
    supabase.from("paths").select("dream").eq("user_id", user.id).maybeSingle(),
  ]);

  // profiles of people in my requests and connections (RLS shows the ones I'm allowed to see)
  const otherIds = [...new Set(connections.map((c) => (c.requester_id === user.id ? c.addressee_id : c.requester_id)))];
  const { data: related } = otherIds.length
    ? await supabase.from("profiles").select(PROFILE_COLUMNS).in("id", otherIds).returns<Profile[]>()
    : { data: [] as Profile[] };

  const allIds = [...new Set([...(people ?? []).map((p) => p.id), ...otherIds])];
  const { data: dreams } = allIds.length ? await supabase.from("paths").select("user_id, dream").in("user_id", allIds) : { data: [] };
  const dreamOf = (id: string) => (dreams ?? []).find((d) => d.user_id === id)?.dream ?? null;

  const me: Person = { ...profile, dream: myPath?.dream ?? null };
  const byId = new Map<string, Person>();
  for (const p of [...(people ?? []), ...(related ?? [])]) byId.set(p.id, { ...p, dream: dreamOf(p.id) });

  const incoming = connections.filter((c) => c.addressee_id === user.id && c.status === "pending");
  const accepted = connections.filter((c) => c.status === "accepted");
  const sent = connections.filter((c) => c.requester_id === user.id && c.status !== "accepted");

  // search and suggestions
  const tokens = words(q);
  let found = (people ?? []).map((p) => byId.get(p.id)!);
  if (role === "youth" || role === "experienced") found = found.filter((p) => p.role === role);
  if (tokens.length) {
    found = found.filter((p) => {
      const hay = [shownName(p, user.id, ""), p.headline, p.city, p.dream ?? "", ...p.skills].join(" ").toLowerCase();
      return tokens.every((w) => hay.includes(w));
    });
  }
  // suggestions (no search) skip people already in your requests or connections
  if (!tokens.length && !role) {
    const linked = new Set(otherIds);
    found = found.filter((p) => !linked.has(p.id));
  }
  const ranked = found
    .map((p) => ({ p, ...reasons(me, p, t) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 24);

  const PersonCard = ({ p, tags }: { p: Person; tags?: string[] }) => (
    <Card className="flex h-full min-w-0 flex-col gap-3 overflow-hidden transition hover:shadow-lift">
      <div className="flex items-center gap-3">
        <Avatar name={shownName(p, user.id, t.common.anonymousProfile)} size={52} src={shownAvatar(p, user.id)} />
        <div className="min-w-0">
          <Link href={`/profile/${p.id}`} className="flex min-h-10 items-center gap-1.5 font-heading text-lg font-bold text-heading hover:text-brand">
            <span className="min-w-0 wrap-anywhere">{shownName(p, user.id, t.common.anonymousProfile)}</span>
            {p.role === "experienced" && isVerified(p) && <BadgeCheck size={16} className="shrink-0 text-lagoon" role="img" aria-label={t.common.verified} />}
          </Link>
          <p className="text-sm wrap-anywhere text-muted">{p.headline || t.common.roles[p.role]}</p>
          {p.city && (
            <p className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
              <MapPin size={12} aria-hidden="true" /> {p.city}
            </p>
          )}
        </div>
      </div>
      {p.dream && (
        <p className="text-xs text-muted wrap-anywhere">
          <Sparkles size={12} className="mr-1 inline text-accent" aria-hidden="true" />
          {p.dream}
        </p>
      )}
      {tags && tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {tags.map((x) => (
            <Tag key={x} tone="lagoon">
              {x}
            </Tag>
          ))}
        </div>
      )}
      {canNetwork(p) && (
        <div className="mt-auto">
          <ConnectionControls state={connectionState(user.id, p.id, connections)} otherId={p.id} t={t} compact />
        </div>
      )}
    </Card>
  );

  return (
    <div className="space-y-8">
      {header}
      <p className="flex items-center gap-2 text-sm font-semibold text-muted">
        <ShieldCheck size={16} className="text-lagoon" aria-hidden="true" /> {N.safety}
      </p>

      {!profile.is_discoverable && (
        <div className="flex flex-wrap items-center gap-3 rounded-3xl border-2 border-dashed border-accent-2 bg-peach-soft p-4">
          <IconTile icon={Eye} tone="peach" />
          <p className="min-w-0 flex-[1_1_14rem] text-sm text-heading">{N.hiddenNote}</p>
          <Link href="/settings" className={btn}>
            {t.common.settings}
          </Link>
        </div>
      )}

      {incoming.length > 0 && (
        <section className="space-y-3" aria-labelledby="incoming">
          <h2 id="incoming" className="flex items-center gap-2 text-2xl font-bold">
            <UserPlus size={22} className="text-accent" aria-hidden="true" /> {N.requests} ({incoming.length})
          </h2>
          <ul className="grid gap-3 [&>li]:min-w-0 sm:grid-cols-2">
            {incoming.map((c) => {
              const p = byId.get(c.requester_id);
              return p ? (
                <li key={c.id}>
                  <PersonCard p={p} />
                </li>
              ) : null;
            })}
          </ul>
        </section>
      )}

      <section className="space-y-3" aria-labelledby="mine">
        <h2 id="mine" className="text-2xl font-bold">
          {N.connections} ({accepted.length})
        </h2>
        {accepted.length === 0 ? (
          <p className="text-sm text-muted">{N.noConnections}</p>
        ) : (
          <ul className="grid gap-3 [&>li]:min-w-0 sm:grid-cols-2 lg:grid-cols-3">
            {accepted.map((c) => {
              const p = byId.get(c.requester_id === user.id ? c.addressee_id : c.requester_id);
              return p ? (
                <li key={c.id}>
                  <PersonCard p={p} />
                </li>
              ) : null;
            })}
          </ul>
        )}
      </section>

      {sent.length > 0 && (
        <section className="space-y-3" aria-labelledby="sent">
          <h2 id="sent" className="text-xl font-bold">
            {N.sent} ({sent.length})
          </h2>
          <ul className="flex flex-wrap gap-2">
            {sent.map((c) => {
              const p = byId.get(c.addressee_id);
              return (
                <li key={c.id} className="flex items-center gap-2 rounded-full border border-border bg-surface py-1 pl-1 pr-3 text-sm">
                  <Avatar name={p ? shownName(p, user.id, t.common.anonymousProfile) : "?"} size={26} src={p ? shownAvatar(p, user.id) : null} />
                  <span className="font-semibold text-heading">{p ? shownName(p, user.id, t.common.anonymousProfile) : t.messages.someone}</span>
                  <ConnectionControls state={{ kind: "sent", id: c.id, cancellable: c.status === "pending" }} otherId={c.addressee_id} t={t} compact />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="space-y-4" aria-labelledby="find">
        <h2 id="find" className="text-2xl font-bold">
          {N.find}
        </h2>
        <form action="/network" className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="q" className="sr-only">{N.searchPh}</label>
            <div className="relative">
              <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input id="q" name="q" defaultValue={q} placeholder={N.searchPh} className={`${input} pl-11`} />
            </div>
          </div>
          <div>
            <label htmlFor="role" className={label}>{t.discover.level}</label>
            <select id="role" name="role" defaultValue={role} className={input}>
              <option value="">{N.roleAll}</option>
              <option value="youth">{N.roleYouth}</option>
              <option value="experienced">{N.roleMentors}</option>
            </select>
          </div>
          <button className={btn}>
            <Search size={16} aria-hidden="true" /> {t.common.search}
          </button>
        </form>
        <p className="text-sm font-bold text-muted">{q || role ? N.results : N.suggested}</p>
        {ranked.length === 0 ? (
          <EmptyState icon={Users} title={N.noResults} body="" />
        ) : (
          <ul className="grid gap-3 [&>li]:min-w-0 sm:grid-cols-2 lg:grid-cols-3">
            {ranked.map(({ p, tags }) => (
              <li key={p.id}>
                <PersonCard p={p} tags={tags} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
