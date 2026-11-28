import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Award, BookOpen, Flame, Route, Trophy, Zap } from "lucide-react";
import { DailyQuests, GameMetric } from "@/components/learn/game-progress";
import { LearningMap } from "@/components/learn/learning-map";
import { Card, IconTile, PageHeader, btnLg } from "@/components/ui";
import { isV3Enabled } from "@/lib/contracts/flags";
import type { Dict } from "@/lib/i18n/dictionaries";
import { getT } from "@/lib/i18n/server";
import { loadGamePath, loadGameProgress, loadWeeklyLeague } from "@/lib/learn/game-data";
import { buildGameMap } from "@/lib/learn/game-map";
import { DAILY_XP_GOAL, type GameProgress } from "@/lib/learn/game-progress";
import { requireOnboarded } from "@/lib/session";
import { loadPathGameView } from "../path/path-data";

export default async function LearnPage() {
  if (!isV3Enabled()) notFound();
  const { supabase, user, profile } = await requireOnboarded();
  if (profile.role === "employer") redirect("/dashboard");

  const { t } = await getT();
  const path = await loadGamePath(supabase, user.id);
  const pathGame = path ? loadPathGameView(supabase, user.id, path.id) : Promise.resolve(null);
  const [game, progress, league] = await Promise.all([
    pathGame,
    loadGameProgress(supabase, user.id, path?.id, pathGame.then((result) => result?.attempts ?? [])),
    loadWeeklyLeague(supabase),
  ]);
  const copy = t.learn.path;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <PageHeader
        icon={BookOpen}
        title={t.nav.learnTab}
        subtitle={game ? path?.dream : undefined}
        action={
          <Link href="/path" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-brand hover:underline">
            <Route size={16} aria-hidden="true" /> {copy.hub.viewPath}
          </Link>
        }
      />
      <LearnStatus progress={progress} t={t} />

      {game ? (
        <LearningMap map={buildGameMap(game.view, game.attempts, game.passedChapterIds)} t={t} />
      ) : (
        <Card className="flex flex-col items-center gap-3 py-8 text-center sm:py-10">
          <IconTile icon={Route} size="lg" />
          <h2 className="text-xl font-bold text-heading">{copy.hub.emptyTitle}</h2>
          <p className="max-w-sm text-sm text-muted">{copy.hub.emptyBody}</p>
          <Link href="/path#create-learning-path" className={`${btnLg} mt-2 w-full sm:w-auto`}>{copy.create.title}</Link>
        </Card>
      )}

      <Card>
        <DailyQuests quests={progress.quests} copy={t.learnGame} />
      </Card>
      <WeeklyLeague league={league} t={t} />
    </div>
  );
}

function LearnStatus({ progress, t }: { progress: GameProgress; t: Dict }) {
  const copy = t.learnGame;
  return (
    <div className="sticky top-[calc(4rem+1px)] z-10 flex items-center gap-2 rounded-2xl border border-border bg-surface p-2.5 shadow-card sm:gap-4 sm:px-4 md:top-[calc(4.5rem+1px)]">
      <dl className="grid min-w-0 flex-1 grid-cols-3 gap-2 sm:gap-4">
        <GameMetric icon={Flame} label={copy.streak} value={copy.days(progress.streak)} color="text-flame-ink" />
        <GameMetric icon={Zap} label={copy.dailyGoal} value={copy.dailyXp(Math.min(progress.dailyXp, DAILY_XP_GOAL), DAILY_XP_GOAL)} color="text-sun-ink" />
        <GameMetric icon={Award} label={`${copy.level} ${progress.level}`} value={`${progress.xp.toLocaleString(t.locale)} ${copy.xp}`} color="text-lagoon-ink" />
      </dl>
      <Link
        href="#weekly-league"
        className="flex min-h-11 min-w-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl bg-lagoon-soft px-2 text-xs font-bold text-lagoon-ink hover:brightness-95 focus-visible:outline-2 focus-visible:outline-lagoon-ink"
      >
        <Trophy size={17} aria-hidden="true" /> {copy.league}
      </Link>
    </div>
  );
}

function WeeklyLeague({ league, t }: { league: Awaited<ReturnType<typeof loadWeeklyLeague>>; t: Dict }) {
  const copy = t.learnGame;
  return (
    <section id="weekly-league" aria-labelledby="league-heading" className="scroll-mt-44 md:scroll-mt-48">
      <Card className="space-y-4">
        <h2 id="league-heading" className="flex items-center gap-2 text-lg font-bold text-heading">
          <Trophy size={20} className="text-sun-ink" aria-hidden="true" /> {copy.weeklyLeague}
        </h2>
        {league.rows.length ? (
          <ol role="list" className="space-y-1">
            {league.rows.map((row) => {
              const name = [row.first_name, row.initials && `${row.initials}.`].filter(Boolean).join(" ") || copy.leagueMember;
              return (
                <li key={row.place} value={row.place} className={`flex min-h-12 items-center gap-3 rounded-xl px-2 py-1.5 ${row.is_me ? "bg-lagoon-soft text-lagoon-ink" : "text-heading"}`}>
                  <span className={`flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums ${row.place <= 3 ? "bg-sun-soft text-sun-ink" : "bg-surface-2 text-muted"}`}>{row.place}</span>
                  <span className="min-w-0 flex-1 text-sm font-semibold wrap-anywhere">{name} {row.is_me && <span className="text-xs">({copy.leagueYou})</span>}</span>
                  <span className="shrink-0 text-sm font-bold tabular-nums">{row.xp.toLocaleString(t.locale)} {copy.xp}</span>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="text-sm text-muted">
            {league.status === "soon" ? copy.leagueSoon : league.status === "error" ? copy.leagueError : copy.leagueEmpty}
          </p>
        )}
      </Card>
    </section>
  );
}
