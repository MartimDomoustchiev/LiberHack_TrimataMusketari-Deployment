import Link from "next/link";
import { redirect } from "next/navigation";
import {
  BadgeCheck,
  ChevronDown,
  Clock,
  Crown,
  Lock,
  MapPin,
  Search,
  SlidersHorizontal,
  Star,
  Telescope,
  Users,
} from "lucide-react";
import { SectionTabs } from "@/components/section-tabs";
import { requireOnboarded } from "@/lib/session";
import { shownAvatar, shownName } from "@/lib/anonymous";

import { takeAiQuota } from "@/lib/ai/usage";
import { cacheKey, readAiCache, writeAiCache } from "@/lib/ai/cache";
import {
  keywordRanking,
  keywordScore,
  rankCandidates,
  type Candidate,
  type RankedCandidate,
} from "@/lib/ai/match";
import {
  Avatar,
  Card,
  EmptyState,
  PageHeader,
  Tag,
  btn,
  btnGhost,
  input,
  label,
  textLink,
} from "@/components/ui";
import {
  OPEN_TO_OPTIONS,
  isPremium,
  isVerified,
  needsVerification,
  type Profile,
} from "@/lib/types";
import { PROFILE_COLUMNS } from "@/lib/profile-columns";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t.titles.discover };
}

const MAX_CANDIDATES = 20;

export default async function DiscoverPage({
  searchParams,
}: PageProps<"/discover">) {
  const { supabase, user, profile } = await requireOnboarded();
  if (profile.role === "youth") redirect("/dashboard");
  const isEmployer = profile.role === "employer";
  const { t, lang } = await getT();
  const D = t.discover;

  const sp = await searchParams;
  const get = (k: string) =>
    typeof sp[k] === "string" ? (sp[k] as string).trim().slice(0, 300) : "";
  const q = get("q");
  const city = get("city");
  // experienced members browse young talent (to endorse and mentor); employers can search everyone
  const level = isEmployer ? get("level") : "youth";
  const openTo = isEmployer ? get("open_to") : "";
  const premium = isEmployer && isPremium(profile);
  const endorsedOnly = premium && get("endorsed") === "1";

  // 1) SQL filters: only discoverable people
  let query = supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("is_discoverable", true)
    .eq("onboarded", true)
    .in("role", ["youth", "experienced"])
    .order("created_at", { ascending: false })
    .limit(100);
  if (city) query = query.ilike("city", `%${city.replace(/[%_]/g, "")}%`);
  if (level === "youth" || level === "experienced")
    query = query.eq("role", level);
  if ((OPEN_TO_OPTIONS as readonly string[]).includes(openTo))
    query = query.contains("open_to", [openTo]);
  const { data: profiles } = await query.returns<Profile[]>();

  const ids = (profiles ?? []).map((p) => p.id);
  const [{ data: achievements }, { data: paths }] = ids.length
    ? await Promise.all([
        supabase
          .from("achievements")
          .select("id, user_id, title, skills")
          .in("user_id", ids)
          .order("achieved_on", { ascending: false })
          .limit(1000),
        supabase.from("paths").select("user_id, dream").in("user_id", ids),
      ])
    : [{ data: [] }, { data: [] }];
  const achievementIds = (achievements ?? []).map((a) => a.id as string);
  const { data: endorsements } = achievementIds.length
    ? await supabase
        .from("endorsements")
        .select("achievement_id")
        .in("achievement_id", achievementIds)
    : { data: [] };

  const candidates: Candidate[] = (profiles ?? [])
    .map((p) => {
      const mine = (achievements ?? []).filter((a) => a.user_id === p.id);
      const mineIds = new Set(mine.map((a) => a.id as string));
      return {
        id: p.id,
        role: p.role as "youth" | "experienced",
        headline: p.headline,
        city: p.city,
        skills: p.skills,
        open_to: p.open_to,
        dream: (paths ?? []).find((x) => x.user_id === p.id)?.dream ?? null,
        achievements: mine.map((a) => ({
          id: a.id as string,
          title: a.title as string,
          skills: a.skills as string[],
        })),
        endorsement_count: (endorsements ?? []).filter((e) =>
          mineIds.has(e.achievement_id as string),
        ).length,
      };
    })
    .filter((c) => !endorsedOnly || c.endorsement_count > 0);

  // 2) With a description: keyword pre-filter (max 20), then AI ranks and explains
  let ranked: RankedCandidate[] = [];
  let note = "";
  let limitHit = false;
  let list = candidates;
  if (q) {
    const scored = candidates
      .map((c) => ({ c, s: keywordScore(q, c) }))
      .sort((a, b) => b.s - a.s);
    const strong = scored.filter((x) => x.s > 0);
    list = (strong.length >= 5 ? strong : scored)
      .slice(0, MAX_CANDIDATES)
      .map((x) => x.c);

    // the same search over the same people shows the saved AI answer (no new AI search used)
    const key = cacheKey(["match", lang, q.toLowerCase(), city.toLowerCase(), level, openTo, endorsedOnly, list.map((c) => c.id)]);
    const cached = list.length ? await readAiCache<RankedCandidate[]>(supabase, user.id, key) : null;
    const listIds = new Set(list.map((c) => c.id));
    if (list.length === 0) {
      ranked = [];
    } else if (cached) {
      ranked = cached.filter((r) => listIds.has(r.candidateId));
    } else {
      const quota = await takeAiQuota(supabase, user.id, "match", t);
      if (!quota.ok) {
        ranked = keywordRanking(q, list, D.keywordReason);
        limitHit = isEmployer && !premium;
        note = limitHit ? t.billing.searchLimit : D.keywordNote(quota.message);
      } else {
        const result = await rankCandidates(q, list, t);
        ranked = result.ranked;
        if (result.usedFallback) note = D.aiBusy;
        else await writeAiCache(supabase, user.id, key, ranked);
      }
    }
  }

  const byId = new Map(candidates.map((c) => [c.id, c]));
  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));
  const display: {
    c: Candidate;
    reason?: string;
    score?: number;
    evidence?: string[];
    byKeywords?: boolean;
  }[] = q
    ? ranked.map((r) => ({
        c: byId.get(r.candidateId)!,
        reason: r.reason,
        score: r.score,
        evidence: r.evidence,
        byKeywords: r.byKeywords,
      }))
    : candidates.slice(0, MAX_CANDIDATES).map((c) => ({ c }));

  return (
    <div className="space-y-6">
      <PageHeader
        icon={isEmployer ? Search : Telescope}
        tone={isEmployer ? "lagoon" : "sun"}
        title={isEmployer ? D.titleEmployer : D.titleExperienced}
        subtitle={isEmployer ? D.subEmployer : D.subExperienced}
      />
      <SectionTabs page="/discover" profile={profile} t={t} />

      {isEmployer && needsVerification(profile) && (
        <p
          role="status"
          className="flex items-start gap-2 rounded-2xl bg-sun-soft px-4 py-3 text-sm font-semibold text-sun-ink"
        >
          <Clock size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{" "}
          {D.pendingNote}
        </p>
      )}

      <Card>
        <form className="space-y-4" action="/discover">
          <div>
            <label htmlFor="q" className={label}>
              {isEmployer ? D.qEmployer : D.qExperienced}
            </label>
            <div className="relative">
              <Search
                size={18}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                id="q"
                name="q"
                defaultValue={q}
                placeholder={D.placeholder}
                className={`${input} pl-11 text-base`}
              />
            </div>
            {isEmployer && (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {D.suggestions.map((sug) => (
                  <a
                    key={sug}
                    href={`/discover?q=${encodeURIComponent(sug)}`}
                    className="inline-flex min-h-11 items-center rounded-full border border-border bg-surface-2 px-3 py-1 text-xs font-bold text-heading transition hover:border-brand hover:text-brand"
                  >
                    {sug}
                  </a>
                ))}
              </div>
            )}
          </div>
          <details
            className="group"
            open={Boolean(
              city || (isEmployer && (level || openTo || endorsedOnly)),
            )}
          >
            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full border border-border bg-surface-2 px-3.5 py-2 text-sm font-bold text-heading">
              <SlidersHorizontal size={15} aria-hidden="true" /> {D.filters}
              <ChevronDown
                size={15}
                className="transition group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <div className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="city" className={label}>
                    {D.city}
                  </label>
                  <input
                    id="city"
                    name="city"
                    defaultValue={city}
                    className={input}
                  />
                </div>
                {isEmployer && (
                  <>
                    <div>
                      <label htmlFor="level" className={label}>
                        {D.level}
                      </label>
                      <select
                        id="level"
                        name="level"
                        defaultValue={level}
                        className={input}
                      >
                        <option value="">{D.anyone}</option>
                        <option value="youth">{t.common.roles.youth}</option>
                        <option value="experienced">
                          {t.common.roles.experienced}
                        </option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="open_to" className={label}>
                        {D.openTo}
                      </label>
                      <select
                        id="open_to"
                        name="open_to"
                        defaultValue={openTo}
                        className={input}
                      >
                        <option value="">{D.any}</option>
                        {OPEN_TO_OPTIONS.map((o) => (
                          <option key={o} value={o}>
                            {t.common.openTo[o]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
              </div>
              {isEmployer &&
                (premium ? (
                  <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-full border border-border bg-surface-2 px-3 py-1.5 text-sm font-semibold has-[:checked]:border-lagoon has-[:checked]:bg-lagoon-soft">
                    <input
                      type="checkbox"
                      name="endorsed"
                      value="1"
                      defaultChecked={endorsedOnly}
                    />
                    <Star size={14} aria-hidden="true" />{" "}
                    {t.billing.endorsedOnly}
                  </label>
                ) : (
                  <a
                    href="/pricing"
                    className="flex min-h-11 w-fit flex-wrap items-center gap-x-2 gap-y-1 rounded-full border border-dashed border-border px-3 py-1.5 text-sm font-semibold text-muted hover:text-heading"
                  >
                    <Lock size={14} aria-hidden="true" />{" "}
                    {t.billing.endorsedOnly}
                    <span className="rounded-full bg-sun-soft px-2 py-0.5 text-xs font-bold text-sun-ink">
                      {t.billing.premiumOnly}
                    </span>
                  </a>
                ))}
            </div>
          </details>
          <button className={`${btn} w-full sm:w-auto`}>
            <Search size={16} aria-hidden="true" /> {t.common.search}
          </button>
        </form>
      </Card>

      {note && (
        <p
          role="status"
          className="flex flex-wrap items-center gap-2 rounded-xl bg-sand-soft px-3 py-2 text-sm"
        >
          {note}
          {limitHit && (
            <a
              href="/pricing"
              className={`${textLink} gap-1 font-bold text-brand`}
            >
              <Crown size={14} aria-hidden="true" /> {t.billing.seePlans}
            </a>
          )}
        </p>
      )}

      {display.length === 0 ? (
        <EmptyState
          icon={Users}
          title={D.noMatch}
          body={q ? D.noMatchQ : D.noMatchEmpty}
        />
      ) : (
        <ul className="space-y-3">
          {display.map(({ c, reason, score, evidence, byKeywords }) => {
            const p = profileById.get(c.id)!;
            return (
              <li key={c.id}>
                <Card className="space-y-3 transition hover:shadow-lift">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <Avatar name={shownName(p, user.id, t.common.anonymousProfile)} size={52} src={shownAvatar(p, user.id)} />
                      <div>
                        <p className="flex items-center gap-1.5 font-heading text-lg font-bold text-heading">
                          {shownName(p, user.id, t.common.anonymousProfile)}
                          {c.role === "experienced" && isVerified(p) && (
                            <BadgeCheck
                              size={17}
                              className="text-lagoon"
                              role="img"
                              aria-label={t.common.verified}
                            />
                          )}
                        </p>
                        <p className="text-sm text-muted">
                          {c.headline || t.common.roles[c.role]}
                        </p>
                        {c.city && (
                          <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-muted">
                            <MapPin size={12} aria-hidden="true" /> {c.city}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {typeof score === "number" && (
                        <span className="rounded-full bg-sand px-2.5 py-0.5 text-xs font-bold text-on-sand">
                          {D.match(score)}
                        </span>
                      )}
                      <Tag tone={c.role === "youth" ? "flame" : "lagoon"}>
                        {t.common.roles[c.role]}
                      </Tag>
                    </div>
                  </div>
                  {reason && (
                    <p className="rounded-2xl bg-surface-2 px-3 py-2 text-sm">
                      {byKeywords ? (
                        <span className="mr-1 font-bold text-muted">
                          {D.keywordLabel}
                        </span>
                      ) : (
                        <span className="mr-1 font-bold text-brand">
                          {D.aiSummary}
                        </span>
                      )}
                      {reason}
                    </p>
                  )}
                  {evidence && evidence.length > 0 && (
                    <p className="text-xs text-muted">
                      {D.basedOn}{" "}
                      {evidence
                        .map(
                          (e) =>
                            c.achievements.find((a) => a.id === e)?.title ??
                            D.field[e] ??
                            e,
                        )
                        .join(", ")}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-1">
                    {c.skills.slice(0, 6).map((s) => (
                      <Tag key={s}>{s}</Tag>
                    ))}
                  </div>
                  {c.open_to.length > 0 && (
                    <p className="text-xs text-muted">
                      {D.openTo}:{" "}
                      {c.open_to.map((o) => t.common.openTo[o] ?? o).join(", ")}
                    </p>
                  )}
                  <div className="flex gap-2 pt-1">
                    <Link href={`/profile/${c.id}`} className={btn}>
                      {isEmployer
                        ? t.common.viewProfileMessage
                        : t.common.viewProfile}
                    </Link>
                    {c.endorsement_count > 0 && (
                      <span className="inline-flex items-center gap-1 self-center rounded-full bg-sun-soft px-2.5 py-1 text-xs font-bold text-sun-ink">
                        <Star size={12} aria-hidden="true" />{" "}
                        {D.endorsements(c.endorsement_count)}
                      </span>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      <Link href="/dashboard" className={btnGhost}>
        {t.common.back}
      </Link>
    </div>
  );
}
