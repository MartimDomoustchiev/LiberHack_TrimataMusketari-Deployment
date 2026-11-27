import Link from "next/link";
import { ArrowRight, Award, Eye, EyeOff, FileText, MessageCircle, Plus, Route, Search, Star, Target, Telescope, User, Users } from "lucide-react";
import { requireOnboarded } from "@/lib/session";
import { Avatar, Card, IconTile, ProgressRing, StatTile, Tag, btn, input } from "@/components/ui";
import type { Achievement, PathStep } from "@/lib/types";

export const metadata = { title: "Home" };

export default async function DashboardPage() {
  const { supabase, user, profile } = await requireOnboarded();
  const firstName = profile.full_name.split(" ")[0] || "there";

  if (profile.role === "employer") {
    const [{ count: candidates }, { count: received }] = await Promise.all([
      supabase.from("profiles").select("id", { count: "exact", head: true }).eq("is_discoverable", true).in("role", ["youth", "experienced"]),
      supabase.from("messages").select("id", { count: "exact", head: true }).eq("recipient_id", user.id),
    ]);
    return (
      <div className="space-y-6">
        <Hello name={profile.full_name} title={`Hi, ${firstName} 👋`} subtitle={profile.company_name || profile.headline} />
        <div className="relative overflow-hidden rounded-[2rem] bg-[#264653] p-6 sm:p-8">
          <span className="absolute -right-10 -top-10 h-48 w-48 rounded-full bg-[#e76f51]/40 blur-3xl" aria-hidden="true" />
          <span className="absolute -bottom-16 left-10 h-48 w-48 rounded-full bg-[#2a9d8f]/40 blur-3xl" aria-hidden="true" />
          <h2 className="relative text-2xl font-bold text-[#fbf6ec] sm:text-3xl">Who are you looking for?</h2>
          <p className="relative mt-1 text-[#e9dfcf]">Describe the person in plain words. AI ranks people by their real progress.</p>
          <form action="/discover" className="relative mt-5 flex flex-col gap-2 sm:flex-row">
            <label htmlFor="dq" className="sr-only">Who do you need?</label>
            <input id="dq" name="q" placeholder="Junior designer in Sofia, can start part-time" className={`${input} bg-white text-[#264653]`} />
            <button className="inline-flex items-center justify-center gap-2 rounded-full bg-[#f4a261] px-6 py-2.5 font-bold text-[#264653] transition hover:brightness-105">
              <Search size={18} aria-hidden="true" /> Search
            </button>
          </form>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <StatTile icon={Users} tone="lagoon" value={candidates ?? 0} label="People open to being found" href="/discover" />
          <StatTile icon={MessageCircle} tone="peach" value={received ?? 0} label="Replies received" href="/messages" />
        </div>
      </div>
    );
  }

  const [{ data: path }, { data: achievements }, { count: received }] = await Promise.all([
    supabase.from("paths").select("id, dream").eq("user_id", user.id).maybeSingle(),
    supabase.from("achievements").select("*").eq("user_id", user.id).order("achieved_on", { ascending: false }).returns<Achievement[]>(),
    supabase.from("messages").select("id", { count: "exact", head: true }).eq("recipient_id", user.id),
  ]);
  const { data: steps } = path
    ? await supabase.from("path_steps").select("*").eq("path_id", path.id).order("position").returns<PathStep[]>()
    : { data: null };
  const ids = (achievements ?? []).map((a) => a.id);
  const { count: endorsements } = ids.length
    ? await supabase.from("endorsements").select("id", { count: "exact", head: true }).in("achievement_id", ids)
    : { count: 0 };

  const done = steps?.filter((s) => s.done).length ?? 0;
  const total = steps?.length ?? 0;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const next = steps?.find((s) => !s.done);
  const recent = (achievements ?? []).slice(0, 3);

  return (
    <div className="space-y-6">
      <Hello name={profile.full_name} title={`Hi, ${firstName} 👋`} subtitle={profile.headline || "Let's keep going."} />

      {!profile.is_discoverable && (
        <div className="flex flex-wrap items-center gap-4 rounded-3xl border-2 border-dashed border-accent-2 bg-peach-soft p-4">
          <IconTile icon={EyeOff} tone="peach" />
          <div className="min-w-0 flex-1">
            <p className="font-bold text-heading">Employers can&apos;t see you yet</p>
            <p className="text-sm text-muted">Turn on “discoverable” when you&apos;re ready. It&apos;s off by default.</p>
          </div>
          <Link href="/settings" className={btn}>
            <Eye size={16} aria-hidden="true" /> Make me visible
          </Link>
        </div>
      )}

      {profile.role === "youth" && (
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div className="relative overflow-hidden rounded-[2rem] bg-linear-to-br from-[#264653] to-[#1f5d5a] p-6 text-white shadow-lift">
            <span className="absolute -right-12 -top-12 h-52 w-52 rounded-full bg-[#e76f51]/35 blur-3xl" aria-hidden="true" />
            <span className="absolute -bottom-14 right-24 h-40 w-40 rounded-full bg-[#e9c46a]/25 blur-3xl" aria-hidden="true" />
            <div className="relative flex items-center gap-4">
              <ProgressRing pct={pct} size={76} label={`${pct}% of your path done`} />
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-[#e9c46a]">Your dream</p>
                <p className="font-heading text-2xl font-bold text-white sm:text-3xl">{path?.dream ?? "Not set yet"}</p>
                <p className="text-sm text-[#d8e6e8]">
                  {done} of {total} steps done
                </p>
              </div>
            </div>
            {next ? (
              <div className="relative mt-6 rounded-2xl bg-white/10 p-4 backdrop-blur">
                <p className="text-xs font-bold uppercase tracking-wider text-[#f4a261]">Next step</p>
                <p className="mt-1 font-heading text-xl font-bold text-white">{next.title}</p>
                {next.description && <p className="mt-1 text-sm text-[#d8e6e8]">{next.description}</p>}
                <Link
                  href={`/log?step=${next.id}`}
                  className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#f4a261] px-5 py-2.5 text-sm font-bold text-[#264653] transition hover:brightness-105"
                >
                  <Plus size={16} aria-hidden="true" /> Log something for this step
                </Link>
              </div>
            ) : (
              <p className="relative mt-6 rounded-2xl bg-white/10 p-4 text-sm">
                {total ? "Every step done. Amazing! Time to apply and keep logging." : "Create your path to see your next step."}
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <StatTile icon={Award} tone="lagoon" value={achievements?.length ?? 0} label="Achievements" href="/log" />
            <StatTile icon={Star} tone="sun" value={endorsements ?? 0} label="Endorsements" href={`/profile/${user.id}`} />
            <StatTile icon={MessageCircle} tone="peach" value={received ?? 0} label="Messages" href="/messages" />
            <StatTile icon={Route} tone="flame" value={`${done}/${total}`} label="Path steps" href="/path" />
          </div>
        </div>
      )}

      {profile.role === "experienced" && (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatTile icon={Award} tone="lagoon" value={achievements?.length ?? 0} label="Achievements" href="/log" />
          <StatTile icon={Star} tone="sun" value={endorsements ?? 0} label="Endorsements received" href={`/profile/${user.id}`} />
          <StatTile icon={MessageCircle} tone="peach" value={received ?? 0} label="Messages" href="/messages" />
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <QuickAction href="/log" icon={Plus} tone="flame" title="Log an achievement" body="Small things count." />
        <QuickAction href="/cv" icon={FileText} tone="lagoon" title="Build my CV" body="AI writes it from your log." />
        {profile.role === "experienced" ? (
          <QuickAction href="/discover" icon={Telescope} tone="sun" title="Discover youth" body="Endorse young talent." />
        ) : (
          <QuickAction href="/path" icon={Target} tone="sun" title="My path" body="See every step." />
        )}
        <QuickAction href={`/profile/${user.id}`} icon={User} tone="peach" title="My public profile" body="What employers see." />
      </div>

      <Card>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold">Recent achievements</h2>
          <Link href="/log" className="inline-flex items-center gap-1 text-sm font-bold text-brand">
            See all <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
        {recent.length > 0 ? (
          <ul className="space-y-3">
            {recent.map((a, i) => (
              <li key={a.id} className="flex items-start gap-3 rounded-2xl bg-surface-2 p-3">
                <IconTile icon={Award} tone={(["lagoon", "flame", "sun"] as const)[i % 3]} size="sm" />
                <div className="min-w-0">
                  <p className="font-bold text-heading">{a.title}</p>
                  <div className="mt-1 flex flex-wrap gap-1">{a.skills.slice(0, 4).map((s) => <Tag key={s}>{s}</Tag>)}</div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Nothing logged yet. Log your first one. Even small things count.</p>
        )}
      </Card>
    </div>
  );
}

function Hello({ name, title, subtitle }: { name: string; title: string; subtitle?: string }) {
  return (
    <div className="flex items-center gap-4">
      <Avatar name={name || "Me"} size={56} />
      <div>
        <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
        {subtitle && <p className="text-muted">{subtitle}</p>}
      </div>
    </div>
  );
}

function QuickAction({ href, icon, tone, title, body }: { href: string; icon: typeof Plus; tone: "flame" | "lagoon" | "sun" | "peach"; title: string; body: string }) {
  return (
    <Link href={href} className="group flex items-center gap-3 rounded-3xl border border-border bg-surface p-4 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift">
      <IconTile icon={icon} tone={tone} />
      <div className="min-w-0 flex-1">
        <p className="font-bold text-heading">{title}</p>
        <p className="text-xs text-muted">{body}</p>
      </div>
      <ArrowRight size={18} className="text-muted transition group-hover:translate-x-0.5 group-hover:text-brand" aria-hidden="true" />
    </Link>
  );
}
