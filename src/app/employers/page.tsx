import Link from "next/link";
import { ArrowRight, BadgeCheck, ClipboardList, MessageCircle, Search, ShieldCheck, TrendingUp } from "lucide-react";
import { btnLg, textLink, type IconType } from "@/components/ui";
import { getOptionalUser } from "@/lib/session";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.jobs.emp.title, description: t.jobs.emp.sub };
}

const STEP_ICONS: IconType[] = [ShieldCheck, ClipboardList, TrendingUp, MessageCircle];

export default async function EmployersPage() {
  const [{ t }, { profile }] = await Promise.all([getT(), getOptionalUser()]);
  const E = t.jobs.emp;
  const isEmployer = profile?.role === "employer";

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-4xl font-bold sm:text-5xl">{E.title}</h1>
      <p className="mt-4 text-lg leading-relaxed text-foreground">{E.sub}</p>

      <section className="mt-8 rounded-2xl border border-border bg-surface p-6 shadow-card sm:p-8">
        <h2 className="text-2xl font-bold">{E.cardTitle}</h2>
        <p className="mt-2 text-foreground">{E.cardBody}</p>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href={isEmployer ? "/listings/new" : "/signup?role=employer"} className={btnLg}>
            {isEmployer ? E.cardCtaSignedIn : E.cardCta} <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <Link href="/pricing" className={`${textLink} font-bold text-brand hover:underline`}>{E.seePlans} →</Link>
        </div>
      </section>

      <section aria-labelledby="emp-how" className="mt-12">
        <h2 id="emp-how" className="text-2xl font-bold sm:text-3xl">{E.howTitle}</h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-2">
          {E.steps.map((s, i) => {
            const Icon = STEP_ICONS[i];
            return (
              <li key={s.title} className="rounded-2xl border border-border bg-surface p-5">
                <span className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-flame-soft text-flame-ink" aria-hidden="true"><Icon size={20} /></span>
                  <span className="font-heading text-lg font-bold text-heading">{i + 1}. {s.title}</span>
                </span>
                <p className="mt-2 text-foreground">{s.body}</p>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="mt-12 flex flex-col gap-4 rounded-2xl bg-lavender p-6 sm:flex-row sm:items-center sm:p-8">
        <Search size={32} className="shrink-0 text-lagoon-ink" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold">{E.alsoTitle}</h2>
          <p className="mt-1 text-foreground">{E.alsoBody}</p>
        </div>
        <Link href={isEmployer ? "/discover" : "/signup?role=employer"} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-lagoon px-5 font-bold text-lagoon-fg hover:brightness-110">
          {E.alsoCta} <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>

      <p className="mt-8 flex items-start gap-2 text-sm text-muted">
        <BadgeCheck size={18} className="mt-0.5 shrink-0 text-lagoon-ink" aria-hidden="true" /> {t.landing.safety}
      </p>
    </div>
  );
}
