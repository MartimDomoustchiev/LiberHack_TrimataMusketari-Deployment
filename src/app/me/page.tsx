import Link from "next/link";
import { Award, ChevronRight, Crown, FileText, Flame, LogOut, Settings, ShieldCheck, UserRound, Zap } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { Avatar, Card, PageHeader } from "@/components/ui";
import { GameMetric } from "@/components/learn/game-progress";
import { avatarUrl } from "@/lib/anonymous";
import { getT } from "@/lib/i18n/server";
import { loadGamePath, loadGameProgress } from "@/lib/learn/game-data";
import { requireOnboarded } from "@/lib/session";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.nav.profile };
}

const row = "flex min-h-14 w-full items-center gap-3 rounded-xl px-3 text-left font-semibold hover:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand";

export default async function ProfileHubPage() {
  const [{ supabase, user, profile }, { t }] = await Promise.all([requireOnboarded(), getT()]);
  const learner = profile.role !== "employer";
  const path = learner ? await loadGamePath(supabase, user.id) : null;
  const progress = learner ? await loadGameProgress(supabase, user.id, path?.id) : null;
  const links = [
    ...(learner ? [
      { href: "/log", icon: Award, text: t.nav.log },
      { href: "/cv", icon: FileText, text: t.nav.cv },
    ] : []),
    { href: `/profile/${user.id}`, icon: UserRound, text: t.me.publicProfile },
    ...(!learner ? [{ href: "/billing", icon: Crown, text: t.me.listingsPremium }] : []),
    ...(profile.is_admin ? [{ href: "/admin", icon: ShieldCheck, text: t.me.admin }] : []),
    { href: "/settings", icon: Settings, text: t.common.settings },
  ];
  const copy = t.learnGame;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={t.nav.profile} />
      <Card className="space-y-5">
        <div className="flex items-center gap-4">
          <Avatar name={profile.full_name} src={avatarUrl(profile.avatar_path)} size={64} />
          <div className="min-w-0">
            <h2 className="text-xl font-bold wrap-anywhere text-heading sm:text-2xl">{profile.full_name}</h2>
            {profile.headline && <p className="mt-1 wrap-anywhere text-muted">{profile.headline}</p>}
          </div>
        </div>
        {progress && (
          <dl className="grid grid-cols-3 gap-3 rounded-xl bg-surface-2 p-3 sm:p-4">
            <GameMetric icon={Award} label={copy.level} value={progress.level} color="text-lagoon-ink" />
            <GameMetric icon={Zap} label={copy.xp} value={progress.xp.toLocaleString(t.locale)} color="text-sun-ink" />
            <GameMetric icon={Flame} label={copy.streak} value={copy.days(progress.streak)} color="text-flame-ink" />
          </dl>
        )}
      </Card>
      <Card>
        <ul role="list" className="divide-y divide-border">
          {links.map(({ href, icon: Icon, text }) => (
            <li key={href}>
              <Link href={href} className={`${row} text-heading`}>
                <Icon className="shrink-0 text-muted" size={20} aria-hidden="true" />
                <span className="flex-1">{text}</span>
                <ChevronRight className="shrink-0 text-muted" size={17} aria-hidden="true" />
              </Link>
            </li>
          ))}
          <li>
            <form action={signOut}>
              <button className={`${row} cursor-pointer text-danger`}>
                <LogOut size={20} className="shrink-0" aria-hidden="true" />
                {t.common.signOut}
              </button>
            </form>
          </li>
        </ul>
      </Card>
    </div>
  );
}
