import "server-only";
import { generateText, Output } from "ai";
import type { SupabaseClient } from "@supabase/supabase-js";
import { withModelFallback } from "@/lib/ai/model";
import { takeAiQuota } from "@/lib/ai/usage";
import { cacheKey, readAiCache, writeAiCache } from "@/lib/ai/cache";
import { blocklistHit } from "@/lib/moderation";
import type { Dict } from "@/lib/i18n/server";
import type { JobLevel, Requirement } from "@/lib/contracts";
import type { ProfileFacts } from "@/lib/linkedin/facts-types";
import { extractRequirements } from "@/lib/compat/requirements";
import { loadJobProfiles, saveJobProfile } from "@/lib/compat/job-profiles";
import {
  RolesSchema,
  buildCareerInput,
  buildCareerPrompt,
  canonicalCareerInput,
  makeCareerCache,
  MIN_ROLES,
  parseCareerCache,
  pickFallbackRoles,
  sanitizeRoles,
  type CachedRole,
  type CareerInput,
  type Lang,
  type RoleDraft,
} from "@/lib/career/careers-core";

/** One suggested career. `id` is the `job_profiles` row (null while that table does not exist yet, so it can't be chosen). */
export type CareerSuggestion = { id: string | null; title: string; level: JobLevel; requirements: Requirement[] };
export type CareerSuggestions = { roles: CareerSuggestion[]; usedFallback: boolean };

/** The one careers call: roles with their requirements. Null when the model fails or returns too little. */
async function askModel(input: CareerInput, languageName: string): Promise<RoleDraft[] | null> {
  try {
    const { system, prompt } = buildCareerPrompt(input, languageName);
    const { output } = await withModelFallback(
      (model, abortSignal) => generateText({ model, abortSignal, maxRetries: 1, output: Output.object({ schema: RolesSchema }), system, prompt }),
      { perModelMs: 20_000, totalMs: 30_000 },
    );
    // titles and skill labels are saved in a shared table, so the free word filter runs over them
    const roles = sanitizeRoles(output.roles, { blocked: (text) => blocklistHit(text) !== null });
    return roles.length >= MIN_ROLES ? roles : null;
  } catch (err) {
    console.error("recommendCareers AI failed", err instanceof Error ? err.message.slice(0, 160) : "error");
    return null;
  }
}

/**
 * Saves each role as a `job_profiles` row (source "role"). A role that already exists keeps its cached
 * requirements (they are reused, not asked for again). A role that comes back with NO requirements gets them from
 * `extractRequirements` (at most 3 such roles, each guarded by its own AI quota).
 */
async function saveRoles(drafts: RoleDraft[], ctx: { supabase: SupabaseClient; userId: string; lang: Lang; t: Dict }): Promise<CachedRole[]> {
  const guard = async () => (await takeAiQuota(ctx.supabase, ctx.userId, "career_reqs", ctx.t)).ok;
  let extractions = 0;
  const out: CachedRole[] = [];
  for (const draft of drafts) {
    const saved = await saveJobProfile({ source: "role", title: draft.title, company: null, city: null, url: null, level: draft.level, requirements: draft.requirements });
    let requirements = saved && saved.requirements.length > 0 ? saved.requirements : draft.requirements;
    if (requirements.length === 0 && extractions < 3) {
      extractions += 1;
      requirements = await extractRequirements({ title: draft.title, description: null, level: draft.level, lang: ctx.lang, guard });
      if (requirements.length > 0) {
        const again = await saveJobProfile({ source: "role", title: draft.title, company: null, city: null, url: null, level: draft.level, requirements });
        if (again) requirements = again.requirements.length > 0 ? again.requirements : requirements;
      }
    }
    out.push({ id: saved?.id ?? null, title: saved?.title ?? draft.title, level: saved?.level ?? draft.level, requirements });
  }
  return out;
}

/**
 * The roles of a cache hit with their ids checked. The cache is the person's own row: it can be older than the roles it
 * names (a role row can be deleted) and the owner can edit it, so an id counts only when it is a real `role` row in
 * `job_profiles` (one query). Any other role is saved again (find or create) and gets the id of that row, or none when the
 * table is not there yet, so a card never offers "Choose" for an id that would fail, and the snapshots never hit a
 * missing row. Where the shared row has requirements, those win over the cached copy.
 */
async function verifyCachedRoles(cachedRoles: CachedRole[]): Promise<CachedRole[]> {
  const ids = cachedRoles.flatMap((role) => (role.id ? [role.id] : []));
  const real = new Map((await loadJobProfiles(ids)).filter((p) => p.source === "role").map((p) => [p.id, p]));
  return Promise.all(
    cachedRoles.map(async (role): Promise<CachedRole> => {
      const known = role.id ? real.get(role.id) : undefined;
      if (known) return { ...role, requirements: known.requirements.length > 0 ? known.requirements : role.requirements };
      const saved = await saveJobProfile({ source: "role", title: role.title, company: null, city: null, url: null, level: role.level, requirements: role.requirements });
      return saved ? { ...role, id: saved.id, requirements: saved.requirements.length > 0 ? saved.requirements : role.requirements } : { ...role, id: null };
    }),
  );
}

/**
 * Recommended careers for the signed-in user (5-8 roles), cached so a page refresh does not call the AI again.
 *
 * 1. The per-user cache (the existing `ai_cache` table, keyed by a hash of the profile facts and the language;
 *    it works before the v3 migration too). A real answer is kept for the cache's 6 hours; a list made without the
 *    AI for 20 minutes.
 * 2. Otherwise one AI call takes ONE quota unit ("career_pick") and returns the roles together with their
 *    requirements. Everything in the answer is cleaned (titles, levels, skills), and the facts are sent as data.
 * 3. Without the AI (quota used up, model down) a small built-in list of common roles that fit the dream or skills is
 *    used, so the page is never empty.
 * Every role is saved as a `job_profiles` row. The list is NOT sorted here: the page ranks it by compatibility.
 * `userId` and `supabase` must be the signed-in user's: the cache and the quota are theirs.
 */
export async function recommendCareers(args: {
  supabase: SupabaseClient;
  userId: string;
  lang: Lang;
  t: Dict;
  profile: { headline: string; declaredSkills: string[]; skills: string[] };
  facts: ProfileFacts;
  dream: string;
}): Promise<CareerSuggestions> {
  const { supabase, userId, lang, t } = args;
  const input = buildCareerInput({ headline: args.profile.headline, dream: args.dream, declaredSkills: args.profile.declaredSkills, profileSkills: args.profile.skills, facts: args.facts });
  const key = `career:${cacheKey({ v: 1, lang, input: canonicalCareerInput(input) })}`;

  const cached = parseCareerCache(await readAiCache<unknown>(supabase, userId, key).catch(() => null));
  if (cached) return { roles: await verifyCachedRoles(cached.roles), usedFallback: cached.fallback };

  const quota = await takeAiQuota(supabase, userId, "career_pick", t);
  const drafts = quota.ok ? await askModel(input, t.ai.language) : null;
  const usedFallback = drafts === null;
  const roles = await saveRoles(drafts ?? pickFallbackRoles(input, lang), { supabase, userId, lang, t });

  await writeAiCache(supabase, userId, key, makeCareerCache(roles, usedFallback)).catch(() => undefined);
  return { roles, usedFallback };
}
