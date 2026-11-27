import Link from "next/link";
import { requireOnboarded } from "@/lib/session";
import { Card, PageHeader, ProgressBar, btn, btnGhost, Tag } from "@/components/ui";
import type { Achievement, PathStep } from "@/lib/types";

export default async function DashboardPage() {
  const { supabase, user, profile } = await requireOnboarded();

  const [{ data: path }, { data: achievements }, { count: messageCount }] = await Promise.all([
    supabase.from("paths").select("id, dream").eq("user_id", user.id).maybeSingle(),
    supabase.from("achievements").select("*").eq("user_id", user.id).order("achieved_on", { ascending: false }).limit(3).returns<Achievement[]>(),
    supabase.from("messages").select("id", { count: "exact", head: true }).eq("recipient_id", user.id),
  ]);
  const { data: steps } = path
    ? await supabase.from("path_steps").select("*").eq("path_id", path.id).order("position").returns<PathStep[]>()
    : { data: null };

  const done = steps?.filter((s) => s.done).length ?? 0;
  const next = steps?.find((s) => !s.done);

  return (
    <div className="space-y-6">
      <PageHeader title={`Hi, ${profile.full_name.split(" ")[0] || "there"} 👋`} subtitle={profile.headline || undefined} />

      {profile.role === "employer" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Card className="space-y-3">
            <h2 className="font-semibold">Find the right person</h2>
            <p className="text-sm text-muted">Describe who you need in plain words. We rank people by their real progress and proof.</p>
            <Link href="/discover" className={btn}>Find talent</Link>
          </Card>
          <Card className="space-y-3">
            <h2 className="font-semibold">Messages</h2>
            <p className="text-sm text-muted">{messageCount ? `You have ${messageCount} received message(s).` : "No replies yet."}</p>
            <Link href="/messages" className={btnGhost}>Open messages</Link>
          </Card>
        </div>
      ) : (
        <>
          {!profile.is_discoverable && (
            <Card className="flex flex-wrap items-center justify-between gap-3 border-brand">
              <div>
                <p className="font-semibold">Employers can&apos;t find you yet</p>
                <p className="text-sm text-muted">Turn on “discoverable” when you&apos;re ready. It&apos;s off by default.</p>
              </div>
              <Link href="/settings" className={btn}>Open settings</Link>
            </Card>
          )}

          {profile.role === "youth" && (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm text-muted">Your dream</p>
                  <p className="text-lg font-semibold">{path?.dream ?? "Not set yet"}</p>
                </div>
                <Link href="/path" className={btnGhost}>Open my path</Link>
              </div>
              {steps && steps.length > 0 && <ProgressBar done={done} total={steps.length} />}
              {next && (
                <div className="rounded-lg bg-brand-soft p-3">
                  <p className="text-xs font-semibold uppercase text-brand">Next step</p>
                  <p className="font-medium">{next.title}</p>
                  <Link href={`/log?step=${next.id}`} className="mt-1 inline-block text-sm font-semibold text-brand">
                    Log something for this step →
                  </Link>
                </div>
              )}
            </Card>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="space-y-3">
              <h2 className="font-semibold">Recent achievements</h2>
              {achievements && achievements.length > 0 ? (
                <ul className="space-y-2 text-sm">
                  {achievements.map((a) => (
                    <li key={a.id}>
                      <span className="font-medium">{a.title}</span>
                      <div className="mt-1 flex flex-wrap gap-1">{a.skills.slice(0, 3).map((s) => <Tag key={s}>{s}</Tag>)}</div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">Nothing logged yet. Log your first one. Even small things count.</p>
              )}
              <Link href="/log" className={btnGhost}>Log an achievement</Link>
            </Card>
            <Card className="space-y-3">
              <h2 className="font-semibold">Your CV</h2>
              <p className="text-sm text-muted">Generate a CV from your achievements. Every line is tied to something you did.</p>
              <Link href="/cv" className={btnGhost}>Open CV builder</Link>
              <Link href={`/profile/${user.id}`} className="block text-sm font-semibold text-brand">View my public profile →</Link>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
