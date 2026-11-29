import Link from "next/link";
import { cache } from "react";
import { notFound } from "next/navigation";
import { Banknote, BriefcaseBusiness, Check, ChevronRight, ExternalLink, MapPin, Sparkles } from "lucide-react";
import { CompanyLogo, postedLabel } from "@/components/listing-ui";
import { MatchBadge } from "@/components/match-badge";
import { Reveal } from "@/components/reveal";
import { AddSkillsButton, BarLink, CopyLinkButton, StickyApplyBar } from "@/components/listing-client";
import { ClearNotice } from "@/components/clear-notice";
import { WhatToLearnPanel } from "@/components/what-to-learn";
import { JobSaveForm } from "@/components/job-save";
import { JobViewTracker } from "@/components/job-view-tracker";
import { jobFlags } from "@/lib/jobs/history";
import { btnLg, textLink } from "@/components/ui";
import { getOptionalUser } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { formatDay } from "@/lib/dates";
import { loadCompanyCard, websiteLabel } from "@/lib/company";
import { getCompany } from "@/lib/companies";
import { LISTING_COLUMNS, formatPay, isLive, skillMatch, type Listing } from "@/lib/listings";
import "@/styles/jobs.css";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Cached per request: the page and its metadata both need the listing. */
const loadListing = cache(async (id: string) => {
  if (!UUID.test(id)) return null;
  const { supabase } = await getOptionalUser();
  const { data } = await supabase.from("listings").select(LISTING_COLUMNS).eq("id", id).maybeSingle<Listing>();
  return data;
});

export async function generateMetadata({ params }: PageProps<"/internships/[id]">) {
  const [{ id }, { t }] = await Promise.all([params, getT()]);
  const l = await loadListing(id);
  return l ? { title: `${l.title} · ${l.company}`, description: l.description.slice(0, 160) } : { title: t.titles.notFound };
}

const glanceLabel = "eyebrow text-heading";

export default async function ListingPage({ params, searchParams }: PageProps<"/internships/[id]">) {
  const [{ id }, sp, { t }, { supabase, user, profile }] = await Promise.all([params, searchParams, getT(), getOptionalUser()]);
  const J = t.jobs;
  const l = await loadListing(id);
  if (!l) notFound();

  // an owner of the listing's company (or whoever posted it, for listings from before companies)
  const ownCompany = user && l.company_id ? await getCompany(supabase, l.company_id) : null;
  const isOwner = Boolean(ownCompany) || user?.id === l.employer_id;
  const candidate = Boolean(profile && profile.role !== "employer");
  const saved = candidate && user ? await jobFlags(supabase, user.id, { kind: "listing", id: l.id }) : { starred: false, report: null };
  const live = isLive(l);
  const [companyRes, pathRes, stepsRes] = await Promise.all([
    supabase.from("listings").select("id", { count: "exact", head: true }).eq("employer_id", l.employer_id).eq("status", "open"),
    candidate && user ? supabase.from("paths").select("id").eq("user_id", user.id).eq("is_active", true).maybeSingle() : Promise.resolve({ data: null }),
    candidate && user
      ? supabase.from("path_steps").select("title, paths!inner(user_id)").eq("paths.user_id", user.id)
      : Promise.resolve({ data: null }),
  ]);
  const openRoles = companyRes.count ?? 0;
  // what the company says about itself (about and website); nothing before migration 74 or for a company that is not hiring
  const company = l.company_id ? await loadCompanyCard(supabase, l.company_id) : null;
  const match = candidate && profile ? skillMatch(l.skills, profile.skills) : null;
  const notice = typeof sp.notice === "string" ? sp.notice : "";
  // true when every missing skill already has its "learn …" step, so the button gives way to a link to the path
  const stepTitles = new Set(((stepsRes.data ?? []) as { title: string }[]).map((s) => s.title.toLowerCase()));
  const alreadyOnPath = Boolean(match) && match!.missing.length > 0 && match!.missing.slice(0, 5).every((s) => stepTitles.has(J.learnStep(s).slice(0, 80).toLowerCase()));
  // "apply" is a message to the company now: the page that opens the conversation about this listing
  const applyHref = `/internships/${l.id}/apply`;
  // messages are only about jobs: a job seeker can write to whoever posted this one while it is live

  const place = l.workplace === "remote" ? J.workplace.remote : [J.workplace[l.workplace], l.city].filter(Boolean).join(" · ");
  const pay = formatPay(l, t, J.paid);

  const applyArea = isOwner ? (
    <>
      <Link href={`/companies/${l.company_id ?? ""}/messages`} className="jb-cta inline-flex min-h-11 items-center rounded-full bg-brand px-6 font-bold text-brand-fg hover:brightness-110">{t.companies.messages}</Link>
      <Link href={`/companies/${l.company_id ?? ""}/listings/${l.id}/edit`} className="inline-flex min-h-11 items-center rounded-full border border-border px-5 font-semibold text-heading hover:border-heading/40">{J.editListing}</Link>
    </>
  ) : !live ? (
    <p className="rounded-full bg-surface-2 px-5 py-2.5 font-semibold text-muted">{J.closedNotice}</p>
  ) : (
    <Link href={applyHref} className="jb-cta inline-flex min-h-12 items-center rounded-full bg-brand px-7 text-lg font-bold text-brand-fg hover:brightness-110">
      {J.apply}
    </Link>
  );

  return (
    <div>
      {notice && <ClearNotice />}
      <nav aria-label={J.breadcrumb} className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
        <Link href="/" className={`${textLink} hover:text-heading`}>{J.home}</Link>
        <ChevronRight size={14} aria-hidden="true" />
        <Link href={l.kind === "job" ? "/internships?kind=job" : "/internships"} className={`${textLink} hover:text-heading`}>{J.kinds[l.kind]}</Link>
        <ChevronRight size={14} aria-hidden="true" />
        <Link href={`/internships?category=${l.category}${l.kind === "job" ? "&kind=job" : ""}`} className={`${textLink} hover:text-heading`}>{J.categories[l.category]}</Link>
        <ChevronRight size={14} aria-hidden="true" />
        <span aria-current="page" className="text-heading">{l.title}</span>
      </nav>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_22rem] lg:gap-12">
        <article className="min-w-0">
          <header className="relative isolate">
            {/* soft shapes drifting behind the hero (decorative) */}
            <div className="jb-ambient" aria-hidden="true"><i /><i /><i /></div>
            <div className="flex items-start gap-4">
              <CompanyLogo name={l.company} size={60} />
              <div className="min-w-0">
                <p className="rise text-lg font-bold text-heading" style={{ "--i": 1 } as React.CSSProperties}>{l.company}</p>
                <h1 className="rise mt-0.5 text-3xl font-bold leading-tight sm:text-4xl" style={{ "--i": 2 } as React.CSSProperties}>{l.title}</h1>
              </div>
            </div>
            <ul className="stagger mt-5 flex flex-wrap gap-x-6 gap-y-2 text-[0.95rem] text-heading sm:text-lg">
              <li className="flex items-center gap-2"><Banknote size={20} aria-hidden="true" />{pay}</li>
              <li className="flex items-center gap-2"><MapPin size={20} aria-hidden="true" />{place}</li>
              <li className="flex items-center gap-2"><BriefcaseBusiness size={20} aria-hidden="true" />{J.schedule[l.schedule]} · {J.kindOne[l.kind]}</li>
            </ul>
            <div id="apply-anchor" className="mt-6 flex flex-wrap items-center gap-3">
              {applyArea}
              <CopyLinkButton label={J.share} copiedLabel={J.copied} />
            </div>
            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-flame-ink">
              <span className="inline-flex items-center gap-2">
                <span className="size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                {postedLabel(l.created_at, t)}
              </span>
              {l.closes_at && <span className="font-normal text-muted">{J.closesOn(formatDay(t.locale, l.closes_at))}</span>}
            </p>
          </header>

          <hr className="my-8 border-border" />
          <Reveal>
          <section aria-labelledby="glance">
            <h2 id="glance" className="text-2xl font-bold">{J.atAGlance}</h2>
            <dl className="mt-5 grid gap-5 sm:grid-cols-2">
              {l.who_can_apply && (
                <div className="sm:col-span-2">
                  <dt className={glanceLabel}>{J.whoCanApply}</dt>
                  <dd className="mt-1 text-foreground">{l.who_can_apply}</dd>
                </div>
              )}
              {l.term && (
                <div>
                  <dt className={glanceLabel}>{J.term}</dt>
                  <dd className="mt-1 text-foreground">{l.term}{l.is_summer ? ` · ${J.summer}` : ""}</dd>
                </div>
              )}
              <div>
                <dt className={glanceLabel}>{J.field}</dt>
                <dd className="mt-1 text-foreground">{J.categories[l.category]}</dd>
              </div>
              <div>
                <dt className={glanceLabel}>{J.workplaceLabel}</dt>
                <dd className="mt-1 text-foreground">{place}</dd>
              </div>
              <div>
                <dt className={glanceLabel}>{J.pay}</dt>
                <dd className="mt-1 text-foreground">{formatPay(l, t, J.payNotListed)}</dd>
              </div>
              {l.skills.length > 0 && (
                <div className="sm:col-span-2">
                  <dt className={glanceLabel}>{J.skills}</dt>
                  <dd className="mt-1 text-foreground">{l.skills.join(" • ")}</dd>
                </div>
              )}
            </dl>
          </section>
          </Reveal>

          <hr className="my-8 border-border" />
          <Reveal>
          <section aria-labelledby="details">
            <h2 id="details" className="text-2xl font-bold">{J.details}</h2>
            <h3 className="mt-5 text-xl font-bold">{J.aboutRole}</h3>
            <div className="mt-3 whitespace-pre-line leading-relaxed text-foreground">{l.description}</div>
          </section>
          </Reveal>
        </article>

        <aside className="stagger space-y-5 lg:sticky lg:top-24 lg:self-start">
          <section className="overflow-hidden rounded-2xl border-2 border-line-accent bg-surface">
            <div className="p-6">
              <p className="eyebrow text-heading">{J.companyProfile}</p>
              <p className="mt-2 font-heading text-2xl font-bold text-heading">{l.company}</p>
              {company?.about && (
                <div className="mt-3">
                  <p className="eyebrow text-heading">{J.aboutCompany}</p>
                  <p className="mt-1 whitespace-pre-line wrap-anywhere text-sm text-foreground">{company.about}</p>
                </div>
              )}
              {company?.website && (
                <a href={company.website} target="_blank" rel="noopener noreferrer" className={`${textLink} mt-3 gap-1.5 text-sm font-bold text-brand underline-offset-2 hover:underline`}>
                  <ExternalLink size={14} aria-hidden="true" /> {websiteLabel(company.website)}
                </a>
              )}
              <p className="mt-2 text-foreground"><strong className="text-heading">{J.openRoles(openRoles)}</strong></p>
              {user && (
                <Link href={`/profile/${l.employer_id}`} className={`${textLink} mt-3 text-sm font-bold text-brand underline-offset-2 hover:underline`}>
                  {J.seeCompany}
                </Link>
              )}

            </div>
          </section>

          {!isOwner && (
            <section className="rounded-2xl border-2 border-line-accent bg-surface p-6">
              <h2 className="text-xl font-bold">{J.matchTitle}</h2>
              {!user ? (
                <>
                  <p className="mt-3 text-foreground">{J.matchSignedOut}</p>
                  <Link href="/signup" className={`${textLink} mt-4 font-bold text-brand hover:underline`}>{J.matchCta}</Link>
                </>
              ) : !match ? (
                <p className="mt-3 text-sm text-muted">{J.employerCantApply}</p>
              ) : l.skills.length === 0 ? (
                <p className="mt-3 text-foreground">{J.matchNoSkills}</p>
              ) : (
                <>
                  <p className="mt-3 flex items-center gap-3">
                    <MatchBadge pct={match.pct} text={J.matchBadge(match.pct)} className="px-3 py-1 text-sm" />
                    <span className="text-sm text-foreground">{J.matchScore(match.have.length, match.have.length + match.missing.length)}</span>
                  </p>
                  {match.have.length > 0 && (
                    <>
                      <p className={`${glanceLabel} mt-5`}>{J.matchHave}</p>
                      <ul className="stagger mt-2 flex flex-wrap gap-1.5">
                        {match.have.map((s) => (
                          <li key={s} className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-1 text-xs font-bold text-success">
                            <Check size={12} strokeWidth={3} aria-hidden="true" className="tick-pop" /> {s}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  {match.missing.length > 0 && (
                    <>
                      <p className={`${glanceLabel} mt-5`}>{J.matchMissing}</p>
                      <ul className="stagger mt-2 flex flex-wrap gap-1.5">
                        {match.missing.map((s) => (
                          <li key={s} className="rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-heading">{s}</li>
                        ))}
                      </ul>
                      {pathRes.data ? (
                        <AddSkillsButton
                          listingId={l.id}
                          alreadyOnPath={alreadyOnPath}
                          labels={{ button: J.matchAddToPath, addedOne: J.matchAddedOne, addedMany: J.matchAddedMany, already: J.matchAlready, seePath: J.matchSeePath }}
                        />
                      ) : (
                        <p className="mt-4 text-sm text-muted">
                          {J.matchNoPath}{" "}
                          <Link href="/path" className="font-bold text-brand hover:underline">{t.nav.path} →</Link>
                        </p>
                      )}
                    </>
                  )}
                </>
              )}
              {candidate && live && (
                <Link href={applyHref} className={`${textLink} mt-5 gap-1.5 text-sm font-bold text-lagoon-ink hover:underline`}>
                  <Sparkles size={15} aria-hidden="true" /> {J.aiDraft}
                </Link>
              )}
            </section>
          )}

          {candidate && live && (
            <section className="rounded-2xl border border-border bg-surface p-6">
              <JobViewTracker job={{ kind: "listing", id: l.id, title: l.title, company: l.company }} />
              <JobSaveForm job={{ kind: "listing", id: l.id, title: l.title, company: l.company }} starred={saved.starred} labels={J.history} />
              <h2 className="mt-6 text-xl font-bold">{J.whatToLearn.title}</h2>
              <div className="mt-4">
                <WhatToLearnPanel kind="listing" id={l.id} labels={J.whatToLearn} initial={saved.report} />
              </div>
            </section>
          )}
        </aside>
      </div>

      {!isOwner && live && profile?.role !== "employer" && (
        <StickyApplyBar anchorId="apply-anchor">
          <CompanyLogo name={l.company} size={40} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold wrap-anywhere text-heading">{l.company}</p>
            <p className="text-sm wrap-anywhere text-foreground sm:text-base">{l.title}</p>
          </div>
          <BarLink href={applyHref}>{J.apply}</BarLink>
        </StickyApplyBar>
      )}

      {!user && live && (
        <div className="mt-12 flex flex-col items-start gap-4 rounded-2xl border border-line-warm bg-sand-soft p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div>
            <p className="font-heading text-2xl font-bold text-heading">{J.promoTitle}</p>
            <p className="mt-1 text-foreground">{J.promoBody}</p>
          </div>
          <Link href="/signup" className={`${btnLg} shrink-0`}>{J.promoCta}</Link>
        </div>
      )}
    </div>
  );
}
