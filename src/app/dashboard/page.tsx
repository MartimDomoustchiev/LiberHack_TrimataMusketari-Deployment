import { requireOnboarded } from "@/lib/session";
import { Avatar } from "@/components/ui";
import { getT } from "@/lib/i18n/server";
import { WelcomeScene } from "@/components/people/welcome-scene";
import { TodayCard } from "@/components/home/today-card";
import { StreakCard } from "@/components/home/streak-card";
import { GoalCard } from "@/components/home/goal-card";
import { FreshJobs } from "@/components/home/fresh-jobs";
import { loadHome } from "@/lib/home/load";
import "@/styles/people.css";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.home };
}

/**
 * The home page: the greeting, then ONE thing to do now (the Today card), then three quiet modules: the streak, the goal
 * and the jobs that fit best. Employers only get the greeting.
 */
export default async function DashboardPage() {
  const { supabase, user, profile } = await requireOnboarded();
  const { lang, t } = await getT();
  const d = t.dashboard;
  const firstName = profile.full_name.split(" ")[0] || "";
  const home = profile.role === "employer" ? null : await loadHome(supabase, user.id);

  return (
    <div className="space-y-6">
      <WelcomeScene>
        <Hello name={profile.full_name} title={d.hi(firstName)} subtitle={profile.headline || d.keepGoing} />
      </WelcomeScene>

      {home && (
        <div className="stagger space-y-6">
          <TodayCard state={home.today} jobNote={home.jobNote} t={t} />
          <div className="grid gap-4 sm:grid-cols-2">
            <StreakCard count={home.streak.count} playedToday={home.streak.playedToday} week={home.streak.week} days={home.streak.days} lang={lang} t={t} />
            {home.goal && <GoalCard dream={home.goal.dream} percent={home.goal.percent} gap={home.goal.gap} t={t} />}
          </div>
          <FreshJobs items={home.fresh} t={t} />
        </div>
      )}
    </div>
  );
}

/** The greeting: the avatar settles in, then the words of the title arrive one after another, then the subtitle. */
function Hello({ name, title, subtitle }: { name: string; title: string; subtitle?: string }) {
  const words = title.split(" ");
  return (
    <div className="flex items-center gap-4 sm:gap-5">
      <span className="people-avatar-settle">
        <Avatar name={name || "Me"} size={64} />
      </span>
      <div>
        <h1 className="text-2xl font-bold leading-tight sm:text-4xl">
          {words.map((w, i) => (
            <span key={i}>
              {i > 0 && " "}
              <span className="people-word rise" style={{ "--i": i + 4 } as React.CSSProperties}>
                {w}
              </span>
            </span>
          ))}
        </h1>
        {subtitle && (
          <p className="rise text-muted" style={{ "--i": words.length + 5 } as React.CSSProperties}>
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}
