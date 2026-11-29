import Link from "next/link";
import { ArrowRight, BadgeCheck, ClipboardList, MessageCircle, ShieldCheck, TrendingUp } from "lucide-react";
import { btnLg, type IconType } from "@/components/ui";
import { Ambient, RiseWords } from "@/components/marketing-fx";
import { Tilt } from "@/components/marketing-tilt";
import { Reveal } from "@/components/reveal";
import { getOptionalUser } from "@/lib/session";
import { listMyCompanies } from "@/lib/companies";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.jobs.emp.title, description: t.jobs.emp.sub };
}

const STEP_ICONS: IconType[] = [ShieldCheck, ClipboardList, TrendingUp, MessageCircle];

export default async function EmployersPage() {
  const [{ t }, { profile, supabase }] = await Promise.all([getT(), getOptionalUser()]);
  const E = t.jobs.emp;
  // signed out -> sign up; signed in without a company -> add one in Companies; with companies -> Companies
  const hasOne = profile && supabase ? (await listMyCompanies(supabase)).length > 0 : false;
  const cta = !profile ? { href: "/signup", label: E.cardCta } : hasOne ? { href: "/companies", label: E.cardCtaSignedIn } : { href: "/companies", label: E.cardCtaAddCompany };

  return (
    <div className="mx-auto max-w-3xl">
      <div className="relative isolate">
        <Ambient />
        <h1 className="text-4xl font-bold sm:text-5xl"><RiseWords text={E.title} /></h1>
        <p className="rise mt-4 text-lg leading-relaxed text-foreground" style={{ "--i": 4 } as React.CSSProperties}>{E.sub}</p>
      </div>

      {/* the one highlighted block on the page: the sign-up card */}
      <Reveal as="section" delay={1} className="mt-8 rounded-2xl border border-border bg-surface p-6 shadow-card sm:p-8">
        <h2 className="text-2xl font-bold">{E.cardTitle}</h2>
        <p className="mt-2 text-foreground">{E.cardBody}</p>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href={cta.href} className={`${btnLg} mk-cta`}>
            {cta.label} <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </Reveal>

      <section aria-labelledby="emp-how" className="mt-12">
        <Reveal as="div"><h2 id="emp-how" className="text-2xl font-bold sm:text-3xl">{E.howTitle}</h2></Reveal>
        <ol className="mt-6 grid gap-4 sm:grid-cols-2">
          {E.steps.map((s, i) => {
            const Icon = STEP_ICONS[i];
            return (
              <Reveal as="li" key={s.title} delay={i % 2}>
                <Tilt className="h-full rounded-2xl border border-border bg-surface p-5" max={5}>
                  <span className="flex items-center gap-3">
                    <span className="mk-step-icon flex size-10 items-center justify-center rounded-xl bg-flame-soft text-flame-ink" aria-hidden="true"><Icon size={20} /></span>
                    <span className="font-heading text-lg font-bold text-heading">{i + 1}. {s.title}</span>
                  </span>
                  <p className="mt-2 text-foreground">{s.body}</p>
                </Tilt>
              </Reveal>
            );
          })}
        </ol>
      </section>

      <Reveal as="div" className="mt-8">
        <p className="flex items-start gap-2 text-sm text-muted">
          <BadgeCheck size={18} className="mt-0.5 shrink-0 text-lagoon-ink" aria-hidden="true" /> {t.landing.safety}
        </p>
      </Reveal>
    </div>
  );
}
